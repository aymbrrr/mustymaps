/**
 * Spots, read from the `spot_cards` view.
 *
 * The view already composes locations with the rating, live-status and hourly
 * aggregates and filters out rows with no spot_type (the recreation entries),
 * so this is a plain select — see supabase/migrations/008_spot_cards_view.sql.
 */
import { supabase } from '../lib/supabase';
import { Spot } from '../domain/models';
import { SpotRepository } from '../domain/ports';
import { SpotCardRow, toSpot } from './mappers';
import { seedPhotos } from './spotPhotos';

/** Supabase phrases errors for developers; the app speaks lowercase. */
function failed(action: string, detail: string): Error {
  return new Error(`couldn't ${action} right now. ${detail}`);
}

/**
 * The view carries no photo column — a spot's photos are derived from its slug
 * and the bucket's seed/ layout, which mappers.ts cannot do without importing
 * the Supabase client it is deliberately kept free of.
 */
function withPhotos(row: SpotCardRow): Spot {
  return { ...toSpot(row), photos: seedPhotos(row.id) };
}

export class SupabaseSpotRepository implements SpotRepository {
  async listSpots(): Promise<Spot[]> {
    const { data, error } = await supabase.from('spot_cards').select('*').order('name');

    if (error) throw failed('load spots', error.message);
    return (data as SpotCardRow[]).map(withPhotos);
  }

  async getSpot(spotId: string): Promise<Spot | null> {
    const { data, error } = await supabase
      .from('spot_cards')
      .select('*')
      .eq('id', spotId)
      .maybeSingle();

    if (error) throw failed('load that spot', error.message);
    return data ? withPhotos(data as SpotCardRow) : null;
  }
}
