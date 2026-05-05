/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type BellType = 'bel' | 'sholat';

export interface Schedule {
  id: string;
  time: string; // HH:mm
  description: string;
  type: BellType;
  soundUrl?: string | null;
  cdMin?: number; // Countdown minutes before event
}

export interface AppConfig {
  volBel: number;
  volSholat: number;
  volCd: number;
  cdEnabled: boolean;
  cdSound: boolean;
  cdUrgent: boolean;
}

export interface City {
  n: string;
  lat: number;
  lon: number;
}
