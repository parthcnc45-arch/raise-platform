import { Request, Response } from 'express';
import { supabase } from '../config/supabase.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const formatEvent = async (event: any) => {
  const { count: applicationCount } = await supabase
    .from('gp_applications')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', event.id)
    .is('deleted_at', null);

  return {
    id: event.id,
    _id: event.id,
    name: event.name,
    event_year: event.event_year,
    application_end_date: event.application_end_date,
    is_active: event.is_active,
    is_selected: event.is_selected,
    application_count: applicationCount || 0,
    created_at: event.created_at,
    updated_at: event.updated_at,
  };
};

// Case-insensitive duplicate name check. LIKE wildcards in the name are escaped so it is an exact match.
const isEventNameTaken = async (name: string, excludeId?: string): Promise<boolean> => {
  const escaped = name.trim().replace(/[\\%_]/g, (char) => `\\${char}`);
  let query = supabase.from('events').select('id').ilike('name', escaped).limit(1);
  if (excludeId) query = query.neq('id', excludeId);
  const { data } = await query;
  return !!data && data.length > 0;
};

const DUPLICATE_NAME_MESSAGE = 'An event with this name already exists';

export const selectGpIntakeEvent = async (req: Request, res: Response) => {
  const { id } = req.params;
  if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
    return res.status(400).json({ success: false, message: 'Invalid event ID format' });
  }

  try {
    const { error } = await supabase.rpc('select_gp_intake_event', { event_id: id });
    if (error?.code === '22023') {
      return res.status(409).json({ success: false, message: 'Select an active event cycle.' });
    }
    if (error) throw error;

    return res.status(200).json({ success: true, message: 'GP intake event updated.' });
  } catch (error) {
    console.error('Error selecting the GP intake event:', error);
    return res.status(500).json({ success: false, message: 'Could not update the GP intake event.' });
  }
};

export const getEvents = async (req: Request, res: Response) => {
  try {
    const MAX_LIMIT = 1000;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit as string) || 10));
    const search = (req.query.search as string) || '';
    const eventYear = parseInt(req.query.event_year as string);

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit - 1;

    const applyFilters = <T extends { eq: any; ilike: any }>(builder: T): T => {
      let filtered = builder;
      if (req.query.activeOnly === 'true') {
        filtered = filtered.eq('is_active', true);
      }
      if (Number.isInteger(eventYear)) {
        filtered = filtered.eq('event_year', eventYear);
      }
      if (search.trim()) {
        filtered = filtered.ilike('name', `%${search.trim()}%`);
      }
      return filtered;
    };

    let { data: events, count, error } = await applyFilters(
      supabase.from('events').select('*', { count: 'exact' })
    )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(startIndex, endIndex);

    // A page beyond the last page is not an error: return an empty page with the real total.
    if (error && (error as any).code === 'PGRST103') {
      const { count: totalCount, error: countError } = await applyFilters(
        supabase.from('events').select('id', { count: 'exact', head: true })
      );
      events = [];
      count = totalCount ?? 0;
      error = countError;
    }

    if (error) {
      console.error('Error fetching events from Supabase:', error);
      return res.status(500).json({ success: false, message: error.message || 'Failed to fetch events' });
    }

    const totalRecords = count || 0;
    const totalPages = Math.ceil(totalRecords / limit);

    const formattedEvents = await Promise.all((events || []).map(formatEvent));

    // Distinct event years (newest first) for the year filter.
    const { data: yearRows } = await supabase.from('events').select('event_year');
    const availableYears = Array.from(
      new Set((yearRows || []).map((row: any) => row.event_year).filter((year: any) => year != null))
    ).sort((a: any, b: any) => b - a);

    res.status(200).json({
      success: true,
      data: formattedEvents,
      availableYears,
      meta: {
        currentPage: page,
        itemsPerPage: limit,
        totalRecords,
        totalPages,
      },
    });
  } catch (error: any) {
    console.error('Error fetching events:', error);
    res.status(500).json({ success: false, message: error?.message || 'Failed to fetch events' });
  }
};

export const createEvent = async (req: Request, res: Response) => {
  try {
    const {
      name,
      event_year,
      application_end_date,
      is_active,
    } = req.body;

    // 1. Validation
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Event name is required',
      });
    }

    if (name.trim().length < 2 || name.trim().length > 25) {
      return res.status(400).json({
        success: false,
        message: 'Event name must be between 2 and 25 characters',
      });
    }

    if (await isEventNameTaken(name)) {
      return res.status(409).json({
        success: false,
        message: DUPLICATE_NAME_MESSAGE,
      });
    }

    if (!application_end_date || typeof application_end_date !== 'string' || !application_end_date.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Application deadline is required',
      });
    }

    const parsedAppEndDate = new Date(application_end_date);
    if (isNaN(parsedAppEndDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format for application_end_date',
      });
    }

    // 3. Event Year
    const parsedYear = Number(event_year);
    if (
      event_year === undefined ||
      event_year === null ||
      String(event_year).trim() === '' ||
      !Number.isInteger(parsedYear) ||
      parsedYear < 1900 ||
      parsedYear > 2100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Event year is required and must be a valid 4-digit year',
      });
    }

    // 5. Insert event
    const { data: newEvent, error: insertError } = await supabase
      .from('events')
      .insert({
        name: name.trim(),
        event_year: parsedYear,
        application_end_date: parsedAppEndDate.toISOString(),
        is_active: is_active === undefined ? true : Boolean(is_active),
      })
      .select('*')
      .single();

    if (insertError || !newEvent) {
      console.error('Error inserting event into Supabase:', insertError);
      return res.status(500).json({
        success: false,
        message: insertError?.message || 'Failed to create event',
      });
    }

    // INSERT RETURNING captures the row before the selection trigger updates it.
    if (typeof newEvent.is_selected === 'boolean') {
      const { data: selection, error } = await supabase
        .from('events')
        .select('is_selected')
        .eq('id', newEvent.id)
        .maybeSingle();

      if (error) console.error('Error reading the new event selection:', error);
      if (selection) newEvent.is_selected = selection.is_selected;
    }

    return res.status(201).json({
      success: true,
      message: 'Event created successfully',
      data: {
        ...newEvent,
        _id: newEvent.id,
      },
    });
  } catch (error: any) {
    console.error('Error creating event:', error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to create event',
    });
  }
};

export const getEventById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    const { data: event, error } = await supabase
      .from('events')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Error fetching event by ID:', error);
      return res.status(500).json({ success: false, message: error.message });
    }

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...event,
        _id: event.id,
      },
    });
  } catch (error: any) {
    console.error('Error fetching event by ID:', error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to fetch event',
    });
  }
};

export const updateEvent = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name,
      event_year,
      application_end_date,
      is_active,
    } = req.body;

    // 1. Validate UUID
    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    // 2. Fetch existing event
    const { data: event, error: fetchError } = await supabase
      .from('events')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError || !event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Event name cannot be empty',
        });
      }
      if (name.trim().length < 2 || name.trim().length > 25) {
        return res.status(400).json({
          success: false,
          message: 'Event name must be between 2 and 25 characters',
        });
      }
      if (await isEventNameTaken(name, id)) {
        return res.status(409).json({
          success: false,
          message: DUPLICATE_NAME_MESSAGE,
        });
      }
      updates.name = name.trim();
    }

    if (is_active !== undefined) {
      updates.is_active = Boolean(is_active);
    }

    if (event_year !== undefined) {
      const parsedYear = Number(event_year);
      if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
        return res.status(400).json({
          success: false,
          message: 'Event year must be a valid 4-digit year',
        });
      }
      updates.event_year = parsedYear;
    }

    if (application_end_date !== undefined) {
      if (!application_end_date || typeof application_end_date !== 'string' || !application_end_date.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Application deadline is required',
        });
      }
      const d = new Date(application_end_date);
      if (isNaN(d.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid application_end_date format',
        });
      }
      updates.application_end_date = d.toISOString();
    }

    const { data: updatedEvent, error: updateError } = await supabase
      .from('events')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updatedEvent) {
      console.error('Error updating event in Supabase:', updateError);
      return res.status(500).json({
        success: false,
        message: updateError?.message || 'Failed to update event',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      data: {
        ...updatedEvent,
        _id: updatedEvent.id,
      },
    });
  } catch (error: any) {
    console.error('Error updating event:', error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to update event',
    });
  }
};

export const deleteEvent = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID format',
      });
    }

    const { data: event, error: fetchError } = await supabase
      .from('events')
      .select('id')
      .eq('id', id)
      .maybeSingle();

    if (fetchError || !event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    // Check if active applications linked to this event
    const { count: applicationCount } = await supabase
      .from('gp_applications')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', id)
      .is('deleted_at', null);

    if ((applicationCount || 0) > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete event because it has ${applicationCount} active application(s) linked to it`,
      });
    }

    const { error: deleteError } = await supabase
      .from('events')
      .delete()
      .eq('id', id);

    if (deleteError) {
      console.error('Error deleting event from Supabase:', deleteError);
      return res.status(500).json({
        success: false,
        message: deleteError.message || 'Failed to delete event',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Event deleted successfully',
      data: { id },
    });
  } catch (error: any) {
    console.error('Error deleting event:', error);
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed to delete event',
    });
  }
};
