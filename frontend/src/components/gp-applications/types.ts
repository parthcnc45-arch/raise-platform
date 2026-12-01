// Shapes returned by the admin GP application endpoints. Fields vary slightly between endpoints
// (camelCase and snake_case, id and _id), so everything except the identifiers is optional.

export type AdminGPApplication = {
  id?: string;
  _id?: string;
  firstName?: string;
  lastName?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  company?: string;
  status?: string;
  created_at?: string;
  createdAt?: string;
  event_id?: string;
  eventId?: string;
  event?: string | { _id?: string; id?: string; name?: string } | null;
  event_name?: string | null;
  events?: { id?: string; name?: string } | null;
  magic_link_accessed?: boolean | null;
  magic_link_access_count?: number | null;
  magic_link_first_accessed_at?: string | null;
  magic_link_last_accessed_at?: string | null;
};

export type EventOption = {
  id?: string;
  _id?: string;
  name?: string;
};

export type AccessLogEntry = {
  ip_address?: string;
  browser?: string;
  os?: string;
  device?: string;
  accessed_at?: string;
};

// Result of GET /gp-applications/:id/details (the token hash is never included).
export type GPApplicationDetails = AdminGPApplication & {
  has_magic_token?: boolean;
  magic_token_consumed_at?: string | null;
  magic_link_locked_until?: string | null;
  magic_link_failed_attempts?: number | null;
  access_logs?: AccessLogEntry[] | null;
};
