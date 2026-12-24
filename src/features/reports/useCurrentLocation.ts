import * as Location from 'expo-location';
import { useCallback, useState } from 'react';

export type CapturedLocation = { latitude: number; longitude: number; addressText: string | null };

type State =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'denied' }
  | { status: 'error'; message: string };

function formatAddress(a: Location.LocationGeocodedAddress): string | null {
  const street = [a.street, a.streetNumber].filter(Boolean).join(', ');
  const text = [street, a.district, a.city].filter(Boolean).join(' - ');
  return text ? text.slice(0, 200) : null;
}

/**
 * Asks for "while using" location only when the user is registering a report.
 * GPS works offline; the street name needs internet, so it is optional.
 */
export function useCurrentLocation() {
  const [state, setState] = useState<State>({ status: 'idle' });

  const capture = useCallback(async (): Promise<CapturedLocation | null> => {
    setState({ status: 'locating' });
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setState({ status: 'denied' });
        return null;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = position.coords;
      let addressText: string | null = null;
      try {
        const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
        addressText = address ? formatAddress(address) : null;
      } catch {
        // Offline: keep the coordinates only.
      }
      setState({ status: 'idle' });
      return { latitude, longitude, addressText };
    } catch (error) {
      setState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível obter a localização' });
      return null;
    }
  }, []);

  return { state, capture };
}
