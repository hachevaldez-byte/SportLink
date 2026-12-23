import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import { buildExternalMapLinks } from '../lib/api';

interface VenueMapProps {
  lat: number;
  lng: number;
  nombre: string;
  direccion?: string;
  notasAcceso?: string | null;
  height?: string;
  onSelectCoords?: (lat: number, lng: number) => void;
}

/**
 * Interactive OpenStreetMap + Leaflet map preview (100% free, zero paid Maps APIs)
 * plus one-click launchers for Google Maps, Waze, and Apple Maps.
 */
export function VenueMap({
  lat,
  lng,
  nombre,
  direccion,
  notasAcceso,
  height = '240px',
  onSelectCoords,
}: VenueMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      const map = L.map(containerRef.current, {
        center: [lat, lng],
        zoom: 15,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const marker = L.circleMarker([lat, lng], {
        radius: 10,
        color: '#17211E',
        weight: 3,
        fillColor: '#15D49D',
        fillOpacity: 0.95,
      })
        .addTo(map)
        .bindPopup(`<strong>${nombre}</strong>${direccion ? `<br/>${direccion}` : ''}`);

      if (onSelectCoords) {
        map.on('click', (e: L.LeafletMouseEvent) => {
          marker.setLatLng(e.latlng);
          onSelectCoords(
            Number(e.latlng.lat.toFixed(6)),
            Number(e.latlng.lng.toFixed(6))
          );
        });
      }

      mapRef.current = map;
      markerRef.current = marker;
    } else {
      mapRef.current.setView([lat, lng], 15);
      markerRef.current?.setLatLng([lat, lng]);
    }

    return () => {
      // Keep instance cleanly disposed on unmount
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [lat, lng, nombre, direccion, onSelectCoords]);

  const links = buildExternalMapLinks(lat, lng, nombre);

  return (
    <div className="rounded-xl border border-ivory-border bg-ivory-elevated overflow-hidden">
      <div ref={containerRef} style={{ height }} className="w-full z-0" />
      <div className="p-3 flex flex-wrap items-center justify-between gap-2 border-t border-ivory-border text-xs">
        <div className="flex items-start gap-2">
          <MapPin className="w-4 h-4 text-piano shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-piano">{nombre}</p>
            {direccion && <p className="text-piano/70">{direccion}</p>}
            {notasAcceso && <p className="text-piano/60 italic mt-0.5">{notasAcceso}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <a
            href={links.googleMaps}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-piano px-2.5 py-1 font-semibold text-ivory-elevated hover:bg-piano-soft"
          >
            Google Maps <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={links.waze}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-mint px-2.5 py-1 font-bold text-piano hover:bg-mint-hover"
          >
            Waze <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={links.appleMaps}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-piano/25 bg-ivory px-2.5 py-1 font-semibold text-piano hover:bg-ivory-border/40"
          >
            Apple Maps <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
