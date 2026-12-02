# GP application form API

Base path: `/api/v1/gp-applications/session`. All routes require the existing `gp_session` cookie. The session identifies the application for both the owner and authorized firm members.

Apply `sql/gp_application_form_only.sql` before `sql/gp_application_form_api.sql`. The second script installs the database functions and registers two private Supabase Storage buckets. The backend requires its Supabase service role credentials.

| Method and path | Request | Result |
| --- | --- | --- |
| GET `/draft` | No body | Returns `steps` keyed 1 through 5, current attachment metadata, submission reference and progress. A new application starts at 0%, with its invitation contact details prefilled. |
| PUT `/draft/steps/:step` | JSON with the full editable snapshot of that step | Returns `lastCompletedStep`, `nextStep`, and `percentage`. |
| POST `/submit` | JSON `{}` | Validates all five saved steps and records submission. First submission returns 201. Retrying returns 200 with the same reference. |
| GET `/submission` | No body | Returns submission, qualification and publication status. |
| PUT `/files/:kind?name=...` | Raw file bytes with matching Content-Type and a URL-encoded original filename | Creates or replaces the current attachment. |
| GET `/files/:kind` | No body | Returns a private download URL valid for five minutes. |
| DELETE `/files/:kind` | No body | Removes the current attachment from the application. Removing a required deck resets completed progress to at most step 2 while preserving other answers. |

## Saving and resuming

Read `GET /draft` to obtain the editable field names and values for each step. For a step save, send back its full `answers` object, any row collection for that step and a boolean `complete`. Omitted answer fields in that step are cleared. Other steps are preserved.

For example, to save an incomplete first step:

```http
PUT /api/v1/gp-applications/session/draft/steps/1
Content-Type: application/json

{"complete":false,"answers":{"firmName":"Example Ventures","firstName":"Sam","lastName":"Lee","contactEmail":"sam@example.org"}}
```

Set `complete` to true for Save & Continue. Each validated step adds 20%. Saving an incomplete draft of the next step leaves progress unchanged. Editing an already completed step requires it to remain valid. Steps cannot be skipped. A submitted application stays editable. Call POST /submit again to resubmit the updated answers.

| Step | Content |
| --- | --- |
| 1 | Company, presenter, contact and team fields in `answers`. |
| 2 | Investment strategy, fundraising and service providers in `answers`. |
| 3 | `answers` contains `performanceOption`, `numberOfFunds` and `supplementalInfo`. Send the ordered `funds` array alongside it. Numeric counts use one row per fund (up to ten). For `na` or `undisclosed`, send an empty array. Upload the PDF before completing this step. |
| 4 | Send `answers: {}` and an ordered `portfolioCompanies` array of zero to three rows. |
| 5 | Profile publication and sharing choices in `answers`. Upload optional images using the files route. |

Fund row fields: `name`, `type`, `vintage`, `asOf`, `size`, `called`, `dpi`, `rvpi`, `netIrr`. Portfolio row fields: `companyName`, `website`, `stage`, `status`, `firstInvestmentYear`, `firstInvestmentAmount`, `initialOwnership`, `totalInvested`, `currentOwnership`, `boardSeat`, `comment`. Array order determines position. Omit UI row IDs. Answer values are strings or null. Rich text fields contain editor markup and must be sanitized when rendered.

For attachments use kind `deck` (PDF, up to 20 MiB), `company_logo` or `headshot` (PNG, JPEG or WebP, up to 5 MiB). Use the files endpoint for file bytes and names. Replaced versions remain in private storage.

Errors use `{ "success": false, "message": "..." }`. Validation failures return 422, out-of-order steps return 409, and invalid or expired sessions return 401.
