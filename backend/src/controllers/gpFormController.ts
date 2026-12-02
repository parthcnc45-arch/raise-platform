import type { Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { supabase } from '../config/supabase.js';
import type { GpSessionRequest } from '../middleware/gpSessionMiddleware.js';
import { isApplicationDeadlinePassed } from './gpApplicationController.js';
import { draftSteps, formProgress, FormRequestError, object, parseStep } from '../services/gpFormFields.js';

function assertApplicationEditable(req: GpSessionRequest) {
  if (isApplicationDeadlinePassed(req.gpApplication)) {
    throw new FormRequestError(
      403,
      'The application deadline for this event has passed. Applications can no longer be edited or submitted.',
    );
  }
}

type DbError = { code?: string; message: string };

function check(error: DbError | null) {
  if (!error) return;
  if (['PT404', 'PT409', 'PT422'].includes(error.code ?? '')) {
    throw new FormRequestError(Number(error.code!.slice(2)), error.message);
  }
  console.error('GP form database operation failed', error.code);
  throw new FormRequestError(500, 'The application database operation could not be completed.');
}

export async function getDraft(req: GpSessionRequest, res: Response) {
  // Embed child rows in a single database read so answers and progress describe the same save.
  const { data, error } = await supabase.from('gp_applications')
    .select(`first_name,last_name,company,email,lp_opted_in,submitted_at,submission_reference,
      answers:gp_application_answers(*),funds:gp_application_funds(*),
      companies:gp_application_portfolio_companies(*),
      decks:gp_application_deck_files(id,original_file_name,mime_type,file_size_bytes),
      images:gp_application_profile_images(id,image_type,original_file_name,mime_type,file_size_bytes)`)
    .eq('id', req.gpApplication.id).is('deleted_at', null)
    .eq('decks.is_current', true).is('decks.removed_at', null)
    .eq('images.is_current', true).is('images.removed_at', null).maybeSingle();
  check(error);
  if (!data) throw new FormRequestError(404, 'Application not found.');
  const saved = Array.isArray(data.answers) ? data.answers[0] : data.answers;
  const answers = saved ?? {};
  // Until step 1 is saved, use the contact information already on the invitation.
  const defaults = {
    applicant_first_name: data.first_name, applicant_last_name: data.last_name,
    firm_name: data.company, contact_email: data.email,
  };
  const progress = formProgress(data.submitted_at ? 5 : answers.last_completed_step ?? 0);
  const deadlinePassed = isApplicationDeadlinePassed(req.gpApplication);
  res.json({ success: true, data: {
    hasSavedDraft: Boolean(saved),
    steps: draftSteps(saved ?? defaults, data.funds, data.companies),
    progress: { ...progress, nextStep: data.submitted_at ? null : progress.nextStep },
    editableAfterSubmission: Boolean(data.submitted_at) && !deadlinePassed,
    isDeadlinePassed: deadlinePassed,
    submittedAt: data.submitted_at, reference: data.submission_reference,
    files: { deck: data.decks[0] ?? null, company_logo: data.images.find(i => i.image_type === 'company_logo') ?? null,
      headshot: data.images.find(i => i.image_type === 'headshot') ?? null },
  } });
}

export async function saveStep(req: GpSessionRequest, res: Response) {
  assertApplicationEditable(req);
  if (!req.is('application/json')) throw new FormRequestError(415, 'Send application/json.');
  const step = Number(req.params.step);
  const { answers, rows, complete } = parseStep(step, req.body);
  const { data, error } = await supabase.rpc('gp_form_save_step', {
    p_id: req.gpApplication.id, p_step: step, p_complete: complete, p_answers: answers, p_rows: rows,
  });
  check(error);
  res.json({ success: true, data: formProgress(data) });
}

export async function submitForm(req: GpSessionRequest, res: Response) {
  assertApplicationEditable(req);
  if (!req.is('application/json')) throw new FormRequestError(415, 'Send an empty JSON object to submit the saved application.');
  if (Object.keys(object(req.body)).length) throw new FormRequestError(400, 'Submit accepts an empty JSON object.');
  const { data, error } = await supabase.rpc('gp_form_submit', { p_id: req.gpApplication.id }).single<{
    reference: string; submitted_at: string; opted_in: boolean; already_submitted: boolean;
  }>();
  check(error);
  if (!data) throw new FormRequestError(500, 'No submission result received.');
  res.status(data.already_submitted ? 200 : 201).json({ success: true, data: {
    submitted: true, reference: data.reference, submittedAt: data.submitted_at, optedIn: data.opted_in,
  } });
}

function attachment(kind: unknown) {
  if (kind === 'deck') return { kind, bucket: 'gp-application-decks', table: 'gp_application_deck_files' };
  if (kind === 'company_logo' || kind === 'headshot') {
    return { kind, bucket: 'gp-application-profile-images', table: 'gp_application_profile_images' };
  }
  throw new FormRequestError(400, 'Choose deck, company_logo or headshot.');
}

function fileType(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

export async function uploadFile(req: GpSessionRequest, res: Response) {
  assertApplicationEditable(req);
  const { kind, bucket } = attachment(req.params.kind);
  const name = req.query.name;
  if (typeof name !== 'string' || !name.trim() || name.length > 255 || /[\\/\x00-\x1f\x7f]/.test(name)) {
    throw new FormRequestError(400, 'Provide the original file name in the name query parameter.');
  }
  const bytes = req.body;
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw new FormRequestError(415, 'Send the file bytes with the file content type.');
  const mime = fileType(bytes);
  if (!mime || !req.is(mime) || (kind === 'deck') !== (mime === 'application/pdf')) {
    throw new FormRequestError(415, 'Decks must be PDF. Images must be PNG, JPEG or WebP. The content type must match the file.');
  }
  const id = randomUUID();
  const path = req.gpApplication.id + '/' + id;
  const storage = supabase.storage.from(bucket);
  const { error: uploadError } = await storage.upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) throw new FormRequestError(502, 'Could not upload the attachment.');
  const { error } = await supabase.rpc('gp_form_set_file', {
    p_id: req.gpApplication.id, p_kind: kind, p_file_id: id, p_name: name.trim(), p_mime: mime,
    p_bytes: bytes.length, p_checksum: createHash('sha256').update(bytes).digest('hex'),
  });
  // A database rejection rolled back the metadata transaction. On an ambiguous network failure,
  // retain the object: a committed attachment must never point to a file we deleted.
  if (error && /^(PT|22|23|42)/.test(error.code)) {
    const { error: cleanupError } = await storage.remove([path]);
    if (cleanupError) console.error('Could not remove an unreferenced GP attachment', id);
  }
  check(error);
  res.status(201).json({ success: true, data: { id, kind, name: name.trim(), mimeType: mime, size: bytes.length } });
}

export async function getFile(req: GpSessionRequest, res: Response) {
  const { kind, bucket, table } = attachment(req.params.kind);
  let query = supabase.from(table).select('storage_path,original_file_name')
    .eq('application_id', req.gpApplication.id).eq('is_current', true).is('removed_at', null);
  if (kind !== 'deck') query = query.eq('image_type', kind);
  const { data, error } = await query.maybeSingle();
  check(error);
  if (!data) throw new FormRequestError(404, 'No current attachment.');
  const result = await supabase.storage.from(bucket).createSignedUrl(data.storage_path, 300);
  if (result.error) throw new FormRequestError(502, 'Could not open the attachment.');
  res.json({ success: true, data: { name: data.original_file_name, url: result.data.signedUrl, expiresIn: 300 } });
}

export async function removeFile(req: GpSessionRequest, res: Response) {
  assertApplicationEditable(req);
  const { kind } = attachment(req.params.kind);
  const { error } = await supabase.rpc('gp_form_set_file', {
    p_id: req.gpApplication.id, p_kind: kind, p_file_id: null, p_name: null, p_mime: null, p_bytes: null, p_checksum: null,
  });
  check(error);
  res.status(204).end();
}
