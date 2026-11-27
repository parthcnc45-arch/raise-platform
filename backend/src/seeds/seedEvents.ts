import 'dotenv/config';
import { supabase } from '../config/supabase.js';

const dummyEvents = [
  {
    name: 'Global Summit 2026',
    event_year: 2026,
    application_end_date: '2026-07-31T23:59:59.000Z',
    is_active: false,
  },
  {
    name: 'Global Summit 2027',
    event_year: 2027,
    application_end_date: '2027-07-31T23:59:59.000Z',
    is_active: false,
  },
];

async function seedEvents() {
  try {
    console.log('[Seed Events] Checking events in Supabase...');

    for (const eventData of dummyEvents) {
      const { data: existing } = await supabase
        .from('events')
        .select('id')
        .eq('name', eventData.name)
        .maybeSingle();

      if (!existing) {
        await supabase.from('events').insert(eventData);
        console.log(`[Seed Events] Created event: ${eventData.name}`);
      } else {
        console.log(`[Seed Events] Event already exists: ${eventData.name}`);
      }
    }

    console.log('[Seed Events] Completed successfully.');
  } catch (error) {
    console.error('[Seed Events Error]', error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

seedEvents();
