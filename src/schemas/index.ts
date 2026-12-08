import { z } from 'zod';

// ─── Shared primitives ───────────────────────────────────────────────────────

export const LatLngSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

// ─── Profiles ────────────────────────────────────────────────────────────────

// How someone gets to the meetup; venues are ranked by everyone's travel time.
export const TravelModeSchema = z.enum(['transit', 'bicycle', 'walk', 'drive']);

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string().min(1).max(50),
  avatar_url: z.string().url().nullable(),
  preferred_travel_mode: TravelModeSchema,
  created_at: z.string().datetime(),
});

// ─── Groups ──────────────────────────────────────────────────────────────────

export const GroupSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(50),
  description: z.string().max(200).nullable(),
  avatar_url: z.string().url().nullable(),
  created_by: z.string().uuid().nullable(),
  invite_code: z.string().length(8),
  created_at: z.string().datetime(),
});

export const CreateGroupSchema = z.object({
  name: z.string().min(1, 'Name is required').max(50),
  description: z.string().max(200).optional(),
});

// ─── Pings ───────────────────────────────────────────────────────────────────

export const PingStatusSchema = z.enum(['open', 'voting', 'confirmed', 'cancelled']);

export const PingSchema = z.object({
  id: z.string().uuid(),
  group_id: z.string().uuid(),
  created_by: z.string().uuid().nullable(),
  message: z.string().min(1).max(500),
  proposed_time: z.string().datetime().nullable(),
  status: PingStatusSchema,
  confirmed_place_id: z.string().uuid().nullable(),
  expires_at: z.string().datetime(),
  vote_timer_minutes: z.number().int().positive().nullable(),
  voting_deadline: z.string().datetime().nullable(),
  places_batch: z.number().int().min(1).max(3),
  created_at: z.string().datetime(),
});

// A meetup time: after now and within 60 days, like the database policy on
// time_suggestions (028).
const MAX_DAYS_AHEAD = 60;
export const MeetupTimeSchema = z
  .string()
  .datetime()
  .refine((iso) => Date.parse(iso) > Date.now(), 'Pick a time in the future')
  .refine(
    (iso) => Date.parse(iso) < Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000,
    `Pick a time in the next ${MAX_DAYS_AHEAD} days`,
  );

export const CreatePingSchema = z.object({
  group_id: z.string().uuid(),
  message: z.string().min(1, 'Message is required').max(500),
  proposed_time: MeetupTimeSchema.nullable().optional(),
  vote_timer_minutes: z.number().int().positive().nullable().optional(),
});

export const SetPingTimeSchema = z.object({
  ping_id: z.string().uuid(),
  proposed_time: MeetupTimeSchema,
});

// ─── Time suggestions ────────────────────────────────────────────────────────

export const TimeSuggestionSchema = z.object({
  id: z.string().uuid(),
  ping_id: z.string().uuid(),
  user_id: z.string().uuid(),
  suggested_time: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const SuggestTimeSchema = z.object({
  ping_id: z.string().uuid(),
  suggested_time: MeetupTimeSchema,
});

// ─── RSVPs ───────────────────────────────────────────────────────────────────

export const RsvpStatusSchema = z.enum(['in', 'out', 'maybe']);

export const RsvpSchema = z.object({
  id: z.string().uuid(),
  ping_id: z.string().uuid(),
  user_id: z.string().uuid(),
  status: RsvpStatusSchema,
  travel_mode: TravelModeSchema,
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  location_updated_at: z.string().datetime().nullable(),
  updated_at: z.string().datetime(),
});

export const UpsertRsvpSchema = z.object({
  ping_id: z.string().uuid(),
  status: RsvpStatusSchema,
  location: LatLngSchema.nullable().optional(),
  travel_mode: TravelModeSchema.optional(),
});

// ─── Places ──────────────────────────────────────────────────────────────────

export const PlaceSourceSchema = z.enum(['osm', 'manual']);

export const PlaceSchema = z.object({
  id: z.string().uuid(),
  ping_id: z.string().uuid(),
  name: z.string().min(1).max(200),
  address: z.string().nullable(),
  latitude: z.number(),
  longitude: z.number(),
  category: z.string().nullable(),
  source: PlaceSourceSchema,
  external_id: z.string().nullable(),
  photo_url: z.string().url().nullable(),
  rating: z.number().min(0).max(5).nullable(),
  suggested_by: z.string().uuid().nullable(),
  batch: z.number().int().min(1).max(3),
  // Longest and average trip of the members who are in, by their own modes.
  travel_minutes_max: z.number().int().nonnegative().nullable(),
  travel_minutes_avg: z.number().int().nonnegative().nullable(),
  created_at: z.string().datetime(),
});

export const SuggestPlaceSchema = z.object({
  ping_id: z.string().uuid(),
  name: z.string().min(1).max(200),
  address: z.string().optional(),
  latitude: z.number(),
  longitude: z.number(),
  category: z.string().optional(),
  external_id: z.string().optional(),
  photo_url: z.string().url().optional(),
  rating: z.number().min(0).max(5).optional(),
});

// ─── Votes ───────────────────────────────────────────────────────────────────

export const VoteSchema = z.object({
  id: z.string().uuid(),
  ping_id: z.string().uuid(),
  place_id: z.string().uuid(),
  user_id: z.string().uuid(),
  created_at: z.string().datetime(),
});

export const CastVoteSchema = z.object({
  ping_id: z.string().uuid(),
  place_id: z.string().uuid(),
});

// ─── Saved places ─────────────────────────────────────────────────────────────

export const SavedPlaceSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  name: z.string().min(1).max(200),
  address: z.string().nullable(),
  latitude: z.number(),
  longitude: z.number(),
  category: z.string().nullable(),
  osm_id: z.string().nullable(),
  created_at: z.string().datetime(),
});

export const AddSavedPlaceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  address: z.string().max(500).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  category: z.string().max(100).optional(),
});

export const UpdateSavedPlaceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200).optional(),
  address: z.string().max(500).nullable().optional(),
  category: z.string().max(100).nullable().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).refine((u) => (u.latitude === undefined) === (u.longitude === undefined), {
  message: 'Latitude and longitude must be updated together',
});

// ─── Place ratings ──────────────────────────────────────────────────────────────

export const PlaceRatingValueSchema = z.enum(['loved_it', 'it_was_fine', 'not_for_me', 'want_to_try']);

export const PlaceRatingSchema = z.object({
  id: z.string().uuid(),
  place_id: z.string().uuid(),
  user_id: z.string().uuid(),
  rating: PlaceRatingValueSchema,
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export const RatePlaceSchema = z.object({
  place_id: z.string().uuid(),
  rating: PlaceRatingValueSchema,
});

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const EmailAuthSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const ChangePasswordSchema = z.object({
  current: z.string().min(1, 'Enter your current password'),
  next: EmailAuthSchema.shape.password,
}).refine((p) => p.next !== p.current, {
  message: 'Choose a password different from the current one',
  path: ['next'],
});


// ─── Feedback ────────────────────────────────────────────────────────────────

export const FeedbackRatingSchema = z.enum(['up', 'down']);

export const SendFeedbackSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('general'),
    message: z.string().trim().min(1, 'Write a few words first').max(1000),
    rating: FeedbackRatingSchema.optional(),
  }),
  z.object({
    kind: z.literal('ping_outcome'),
    ping_id: z.string().uuid(),
    rating: FeedbackRatingSchema,
    message: z.string().trim().max(1000).optional(),
  }),
]);
// ─── Exported types ───────────────────────────────────────────────────────────

export type Profile = z.infer<typeof ProfileSchema>;
export type TravelMode = z.infer<typeof TravelModeSchema>;
export type Group = z.infer<typeof GroupSchema>;
export type CreateGroup = z.infer<typeof CreateGroupSchema>;
export type Ping = z.infer<typeof PingSchema>;
export type PingStatus = z.infer<typeof PingStatusSchema>;
export type CreatePing = z.infer<typeof CreatePingSchema>;
export type SetPingTime = z.infer<typeof SetPingTimeSchema>;
export type TimeSuggestion = z.infer<typeof TimeSuggestionSchema>;
export type SuggestTime = z.infer<typeof SuggestTimeSchema>;
export type Rsvp = z.infer<typeof RsvpSchema>;
export type RsvpStatus = z.infer<typeof RsvpStatusSchema>;
export type UpsertRsvp = z.infer<typeof UpsertRsvpSchema>;
export type Place = z.infer<typeof PlaceSchema>;
export type PlaceSource = z.infer<typeof PlaceSourceSchema>;
export type SuggestPlace = z.infer<typeof SuggestPlaceSchema>;
export type Vote = z.infer<typeof VoteSchema>;
export type CastVote = z.infer<typeof CastVoteSchema>;
export type SavedPlace = z.infer<typeof SavedPlaceSchema>;
export type AddSavedPlace = z.infer<typeof AddSavedPlaceSchema>;
export type UpdateSavedPlace = z.infer<typeof UpdateSavedPlaceSchema>;
export type PlaceRatingValue = z.infer<typeof PlaceRatingValueSchema>;
export type PlaceRating = z.infer<typeof PlaceRatingSchema>;
export type RatePlace = z.infer<typeof RatePlaceSchema>;
export type EmailAuth = z.infer<typeof EmailAuthSchema>;
export type FeedbackRating = z.infer<typeof FeedbackRatingSchema>;
export type SendFeedback = z.infer<typeof SendFeedbackSchema>;
export type ChangePassword = z.infer<typeof ChangePasswordSchema>;
