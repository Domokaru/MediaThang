import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceTransport } from '../services/deviceTransport';
import type {
  WeatherHourPoint,
  WeatherLocation,
  WeatherRadarSnapshot,
  WeatherSnapshot,
  WeatherTempUnit,
} from '../types/provider';

const STORAGE_LOCATION_KEY = 'nocturne_yt_weather_location';
const STORAGE_UNIT_KEY = 'nocturne_yt_weather_unit';
const STORAGE_CACHE_KEY = 'nocturne_yt_weather_cache';

export const PRESET_WEATHER_LOCATIONS: WeatherLocation[] = [
  { name: 'Seattle', region: 'WA', latitude: 47.6062, longitude: -122.3321 },
  { name: 'Miami', region: 'FL', latitude: 25.7617, longitude: -80.1918 },
  { name: 'New York', region: 'NY', latitude: 40.7128, longitude: -74.006 },
  { name: 'Denver', region: 'CO', latitude: 39.7392, longitude: -104.9903 },
  { name: 'Chicago', region: 'IL', latitude: 41.8781, longitude: -87.6298 },
  { name: 'Los Angeles', region: 'CA', latitude: 34.0522, longitude: -118.2437 },
];

const DEFAULT_LOCATION = PRESET_WEATHER_LOCATIONS[0];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function wmoCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1) return 'Mostly Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code === 85 || code === 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Fair';
}

export function wmoCodeToShortState(code: number): string {
  if (code === 0 || code === 1) return 'Clear';
  if (code === 2) return 'Pt Cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Frz Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code === 85 || code === 86) return 'Snow Shwr';
  if (code >= 95) return 'Storm';
  return 'Fair';
}

function formatHourlyClockLabel(isoLocalTime: string | undefined, offset: number): string {
  if (offset === 0) return 'Now';
  if (isoLocalTime && isoLocalTime.length >= 13) {
    const hour24 = Number.parseInt(isoLocalTime.slice(11, 13), 10);
    if (!Number.isNaN(hour24)) {
      const period = hour24 >= 12 ? 'PM' : 'AM';
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${hour12} ${period}`;
    }
  }
  const fallback = new Date(Date.now() + offset * 3600_000);
  const h24 = fallback.getHours();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12} ${period}`;
}

function degreesToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface OpenMeteoForecastResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    weather_code?: number[];
  };
  daily?: {
    sunrise?: string[];
    sunset?: string[];
  };
}

interface OpenMeteoGeoResponse {
  results?: Array<{
    name?: string;
    admin1?: string;
    country_code?: string;
    latitude?: number;
    longitude?: number;
  }>;
}

export function useWeatherFeed(
  onLog?: (message: string) => void,
  onToast?: (message: string) => void
) {
  const [location, setLocationState] = useState<WeatherLocation>(() =>
    readJson<WeatherLocation>(STORAGE_LOCATION_KEY, DEFAULT_LOCATION)
  );
  const [unit, setUnitState] = useState<WeatherTempUnit>(() =>
    readJson<WeatherTempUnit>(STORAGE_UNIT_KEY, 'fahrenheit')
  );
  const [snapshot, setSnapshot] = useState<WeatherSnapshot | null>(() =>
    readJson<WeatherSnapshot | null>(STORAGE_CACHE_KEY, null)
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState<boolean>(false);
  const [radarSnapshot, setRadarSnapshot] = useState<WeatherRadarSnapshot | null>(null);
  const [radarLoading, setRadarLoading] = useState<boolean>(false);
  const [radarError, setRadarError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);
  const manualOverrideRef = useRef<boolean>(false);
  const locationRef = useRef<WeatherLocation>(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_LOCATION_KEY, JSON.stringify(location));
      window.localStorage.setItem(STORAGE_UNIT_KEY, JSON.stringify(unit));
    } catch {
      // Ignore storage errors
    }
  }, [location, unit]);

  const fetchForecast = useCallback(
    async (loc: WeatherLocation, tempUnit: WeatherTempUnit, announce = false) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++requestIdRef.current;
      const timeoutId = window.setTimeout(() => controller.abort(), 7000);

      setLoading(true);
      setError(null);

      const windUnitParam = tempUnit === 'fahrenheit' ? 'mph' : 'kmh';
      const url =
        `https://api.open-meteo.com/v1/forecast` +
        `?latitude=${loc.latitude.toFixed(4)}` +
        `&longitude=${loc.longitude.toFixed(4)}` +
        `&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m` +
        `&hourly=temperature_2m,precipitation_probability,weather_code` +
        `&daily=sunrise,sunset` +
        `&temperature_unit=${tempUnit}` +
        `&wind_speed_unit=${windUnitParam}` +
        `&forecast_days=2` +
        `&timezone=auto`;

      try {
        let data: OpenMeteoForecastResponse;
        const transportStatus = deviceTransport.getStatus();
        if (transportStatus.wsConnected || transportStatus.mode === 'device_ws') {
          const { data: relayed } = await deviceTransport.requestFeed<OpenMeteoForecastResponse>(
            'feeds.weather',
            {
              lat: Number(loc.latitude.toFixed(4)),
              lon: Number(loc.longitude.toFixed(4)),
              unit: tempUnit,
            },
            url
          );
          data = relayed;
        } else {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) {
            throw new Error(`Open-Meteo HTTP ${res.status}`);
          }
          data = (await res.json()) as OpenMeteoForecastResponse;
        }

        // Drop stale response if a newer city/unit request superseded this one
        if (reqId !== requestIdRef.current || controller.signal.aborted) {
          return;
        }

        const current = data.current;
        const hourlyTimes = data.hourly?.time ?? [];
        const hourlyTemps = data.hourly?.temperature_2m ?? [];
        const hourlyPrecip = data.hourly?.precipitation_probability ?? [];
        const hourlyCodes = data.hourly?.weather_code ?? [];

        if (!current || typeof current.temperature_2m !== 'number') {
          throw new Error('Incomplete forecast payload from Open-Meteo');
        }

        const currentPrefix = current.time ? current.time.slice(0, 13) : '';
        let startIdx = hourlyTimes.findIndex((t) => t.startsWith(currentPrefix));
        if (startIdx < 0) startIdx = 0;

        const points: WeatherHourPoint[] = [];
        for (let offset = 0; offset < 6; offset += 1) {
          const idx = startIdx + offset;
          if (idx < hourlyTemps.length) {
            const wmo = hourlyCodes[idx] ?? current.weather_code ?? 0;
            points.push({
              label: formatHourlyClockLabel(hourlyTimes[idx], offset),
              temp: Math.round(hourlyTemps[idx]),
              precipProb: Math.round(hourlyPrecip[idx] ?? 0),
              wmoCode: wmo,
              precipLabel: wmoCodeToShortState(wmo),
            });
          }
        }

        const sunriseIso = data.daily?.sunrise?.[0];
        const sunsetIso = data.daily?.sunset?.[0];
        let isDaylight: boolean | undefined;
        if (current.time && sunriseIso && sunsetIso) {
          isDaylight = current.time >= sunriseIso && current.time < sunsetIso;
        }

        const nextSnapshot: WeatherSnapshot = {
          locationName: loc.region ? `${loc.name}, ${loc.region}` : loc.name,
          currentTemp: Math.round(current.temperature_2m),
          conditionLabel: wmoCodeToLabel(current.weather_code ?? 0),
          wmoCode: current.weather_code ?? 0,
          windSpeed: Math.round(current.wind_speed_10m ?? 0),
          windUnit: tempUnit === 'fahrenheit' ? 'mph' : 'km/h',
          windCompass: degreesToCompass(current.wind_direction_10m ?? 0),
          precipProbNow: points[0]?.precipProb ?? 0,
          hourly: points,
          sunriseIso,
          sunsetIso,
          isDaylight,
          fetchedAtIso: new Date().toISOString(),
          unit: tempUnit,
        };

        setSnapshot(nextSnapshot);
        try {
          window.localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(nextSnapshot));
        } catch {
          // Ignore storage quota issues
        }
        onLog?.(
          `Open-Meteo synced ${nextSnapshot.locationName}: ${nextSnapshot.currentTemp}°${
            tempUnit === 'fahrenheit' ? 'F' : 'C'
          } (${nextSnapshot.conditionLabel})`
        );
        if (announce) {
          onToast?.(`Weather updated: ${nextSnapshot.locationName}`);
        }
      } catch (err) {
        if (reqId !== requestIdRef.current || (err as Error).name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Unable to reach Open-Meteo';
        setError(msg);
        onLog?.(`Open-Meteo fetch failed (${msg}); serving cached forecast if available`);
      } finally {
        window.clearTimeout(timeoutId);
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [onLog, onToast]
  );

  // Initial fetch + refresh when location or unit changes + 15-minute cadence
  useEffect(() => {
    void fetchForecast(location, unit, false);
    const interval = window.setInterval(() => {
      void fetchForecast(location, unit, false);
    }, 15 * 60 * 1000);
    return () => {
      window.clearInterval(interval);
      abortRef.current?.abort();
    };
  }, [location, unit, fetchForecast]);

  // Automatically sync Weather the instant Android connects over Bluetooth SPP
  const prevPhoneConnectedRef = useRef<boolean>(deviceTransport.getStatus().phoneConnected);
  useEffect(() => {
    return deviceTransport.subscribe((status) => {
      if (status.phoneConnected && !prevPhoneConnectedRef.current) {
        void fetchForecast(location, unit, false);
      }
      prevPhoneConnectedRef.current = status.phoneConnected;
    });
  }, [location, unit, fetchForecast]);

  // Receive automatic coarse Phone GPS or explicit manual city updates pushed by Android Companion over Bluetooth SPP
  useEffect(() => {
    return deviceTransport.subscribeEvents((evt) => {
      if (evt.event !== 'location.update') return;
      const lat = Number(evt.latitude);
      const lon = Number(evt.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      const isManualCity = evt.manual === true;
      const isGpsReset = evt.source === 'phone_gps_reset';

      if (!isManualCity && !isGpsReset && manualOverrideRef.current) return;

      const curr = locationRef.current;
      const movedKm = haversineKm(curr.latitude, curr.longitude, lat, lon);
      const nextName = evt.name?.trim() || 'Current Location';
      const nextRegion = evt.region?.trim() || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
      if (!isManualCity && !isGpsReset && movedKm < 2.5 && curr.name === nextName) return;

      if (isManualCity) {
        manualOverrideRef.current = true;
      } else if (isGpsReset) {
        manualOverrideRef.current = false;
      }

      const phoneLoc: WeatherLocation = {
        name: nextName,
        region: nextRegion,
        latitude: lat,
        longitude: lon,
      };
      setLocationState(phoneLoc);
      if (isManualCity) {
        onToast?.(`Weather city -> ${nextName}`);
        onLog?.(`Android app set weather city -> ${nextName}${nextRegion ? `, ${nextRegion}` : ''}`);
      } else if (isGpsReset) {
        onToast?.(`Weather -> Phone GPS (${nextName})`);
        onLog?.(`Android app reset weather to Phone GPS -> ${nextName}`);
      } else {
        onLog?.(`Phone GPS synced location -> ${nextName}${nextRegion ? `, ${nextRegion}` : ''}`);
      }
    });
  }, [onLog, onToast]);

  const selectLocation = useCallback(
    (loc: WeatherLocation) => {
      manualOverrideRef.current = true;
      setLocationState(loc);
      onToast?.(`Weather city -> ${loc.name}`);
    },
    [onToast]
  );

  const searchCity = useCallback(
    async (query: string): Promise<boolean> => {
      const clean = query.trim();
      if (!clean) return false;
      setGeoBusy(true);
      setError(null);
      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          clean
        )}&count=1&language=en&format=json`;
        const { data } = await deviceTransport.requestFeed<OpenMeteoGeoResponse>(
          'feeds.geocode',
          { query: clean },
          url
        );
        const hit = data.results?.[0];
        if (!hit || typeof hit.latitude !== 'number' || typeof hit.longitude !== 'number') {
          setError(`City "${clean}" not found`);
          return false;
        }
        const resolved: WeatherLocation = {
          name: hit.name ?? clean,
          region: hit.admin1 ?? hit.country_code,
          latitude: hit.latitude,
          longitude: hit.longitude,
        };
        manualOverrideRef.current = true;
        setLocationState(resolved);
        onToast?.(`Weather -> ${resolved.name}`);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'City lookup failed');
        return false;
      } finally {
        setGeoBusy(false);
      }
    },
    [onToast]
  );

  const useBrowserGps = useCallback(() => {
    manualOverrideRef.current = false;
    const status = deviceTransport.getStatus();

    // On Car Thing hardware (or whenever Android companion bridge is connected), pull Phone GPS via Bluetooth SPP
    if (status.wsConnected || status.mode === 'device_ws') {
      setGeoBusy(true);
      setError(null);
      void deviceTransport
        .requestDeviceRpc<{
          latitude?: number;
          longitude?: number;
          name?: string;
          region?: string;
        }>('feeds.location', {})
        .then((res) => {
          setGeoBusy(false);
          if (
            typeof res?.latitude === 'number' &&
            typeof res?.longitude === 'number' &&
            Number.isFinite(res.latitude) &&
            Number.isFinite(res.longitude)
          ) {
            const phoneLoc: WeatherLocation = {
              name: res.name?.trim() || 'Current Location',
              region: res.region?.trim() || `${res.latitude.toFixed(2)}, ${res.longitude.toFixed(2)}`,
              latitude: res.latitude,
              longitude: res.longitude,
            };
            setLocationState(phoneLoc);
            onToast?.(`Synced Phone GPS: ${phoneLoc.name}`);
            onLog?.(`Phone GPS on-demand sync -> ${phoneLoc.name}`);
          } else {
            setError('Phone GPS unavailable — enable Location in MediaThang Android app');
          }
        })
        .catch((err) => {
          setGeoBusy(false);
          setError(
            err instanceof Error
              ? err.message
              : 'Phone GPS unavailable — enable Location in MediaThang Android app'
          );
        });
      return;
    }

    if (!('geolocation' in navigator)) {
      setError('Browser geolocation is unavailable');
      return;
    }
    setGeoBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        const gpsLoc: WeatherLocation = {
          name: 'Current Location',
          region: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setLocationState(gpsLoc);
        onToast?.('Weather synced to GPS');
      },
      () => {
        setGeoBusy(false);
        setError('Location permission denied — pick a city instead');
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600_000 }
    );
  }, [onLog, onToast]);

  const toggleUnit = useCallback(() => {
    setUnitState((prev) => {
      const next: WeatherTempUnit = prev === 'fahrenheit' ? 'celsius' : 'fahrenheit';
      onToast?.(`Weather units -> °${next === 'fahrenheit' ? 'F' : 'C'}`);
      return next;
    });
  }, [onToast]);

  const fetchRadar = useCallback(async () => {
    const loc = locationRef.current;
    setRadarLoading(true);
    setRadarError(null);
    try {
      const lat = Number(loc.latitude.toFixed(4));
      const lon = Number(loc.longitude.toFixed(4));
      const url = `/api/weather/radar?lat=${lat}&lon=${lon}&zoom=7`;
      const { data, via } = await deviceTransport.requestFeed<WeatherRadarSnapshot>(
        'feeds.weather.radar',
        { lat, lon, zoom: 7 },
        url
      );
      setRadarSnapshot({
        ...data,
        locationName: loc.region ? `${loc.name}, ${loc.region}` : loc.name,
      });
      onLog?.(`Rain radar synced for ${loc.name} via ${via}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch rain radar';
      setRadarError(msg);
      onLog?.(`Rain radar fetch failed (${msg})`);
    } finally {
      setRadarLoading(false);
    }
  }, [onLog]);

  return {
    location,
    unit,
    snapshot,
    loading,
    geoBusy,
    error,
    radarSnapshot,
    radarLoading,
    radarError,
    fetchRadar,
    selectLocation,
    searchCity,
    useBrowserGps,
    toggleUnit,
    refresh: () => void fetchForecast(location, unit, true),
  };
}
