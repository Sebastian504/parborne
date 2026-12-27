import type { Ride } from './types';

/** What a ride is called: its route or workout, else "Free ride" */
export const rideName = (ride: Ride): string =>
  ride.route?.file.name ?? ride.workout?.resolved.name ?? 'Free ride';
