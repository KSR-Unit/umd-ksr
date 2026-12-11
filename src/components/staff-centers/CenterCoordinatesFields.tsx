import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { MapPin } from 'lucide-react';
import type { MasterCenter } from '@/types/staffCenters';

interface Props {
  form: Partial<MasterCenter>;
  onChange: (values: Partial<MasterCenter>) => void;
  children: ReactNode;
}

function parseCoords(raw: string) {
  const match = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function CenterCoordinatesFields({ form, onChange, children }: Props) {
  const [gpsStatus, setGpsStatus] = useState('');
  const [locating, setLocating] = useState(false);
  const [pending, setPending] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const parsedCoords = parseCoords(form.raw_lat_long || '');

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('เบราว์เซอร์นี้ไม่รองรับ GPS กรุณากรอกพิกัด');
      return;
    }
    setLocating(true);
    setGpsStatus('');
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setPending({ lat, lng, accuracy: pos.coords.accuracy });
      setLocating(false);
    }, () => {
      setGpsStatus('ดึงพิกัดไม่ได้ กรุณาอนุญาตการเข้าถึงตำแหน่ง หรือกรอกพิกัดเอง');
      setLocating(false);
    }, { enableHighAccuracy: true, timeout: 12000 });
  };

  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      {children}
      <div className="space-y-1">
        <label htmlFor="mc-gps" className="block text-sm font-semibold text-slate-800">พิกัดสถานที่</label>
        <div className="flex gap-2">
          <input id="mc-gps" value={form.raw_lat_long || ''} onChange={(e) => {
            const raw = e.target.value;
            const coords = parseCoords(raw);
            setGpsStatus('');
            onChange({ raw_lat_long: raw, latitude: coords?.lat ?? null, longitude: coords?.lng ?? null });
          }} placeholder="13.7563, 100.5018" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          <button type="button" onClick={handleGetGps} disabled={locating} className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <span>{locating ? 'กำลังค้นหา…' : 'ดึง GPS'}</span>
          </button>
        </div>
      </div>
      {gpsStatus && <p role="status" className="text-sm text-rose-700 sm:col-span-2">{gpsStatus}</p>}
      {pending && createPortal(
        <ModalDialog open onClose={() => setPending(null)} title="ตรวจสอบพิกัดที่ตั้งศูนย์"
          subtitle="ตรวจพิกัดจากอุปกรณ์ก่อนนำไปใช้ในแบบคำขอ">
          <CoordinateMap coords={pending} expanded />
          <dl className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">ละติจูด</dt><dd>{pending.lat}</dd></div>
            <div><dt className="font-semibold">ลองจิจูด</dt><dd>{pending.lng}</dd></div>
            <div><dt className="font-semibold">ความคลาดเคลื่อนโดยประมาณ</dt><dd>{Math.round(pending.accuracy)} เมตร</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setPending(null)}
              className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold">กลับไปแก้พิกัด</button>
            <button type="button" onClick={() => {
              const { lat, lng } = pending;
              onChange({ latitude: lat, longitude: lng, raw_lat_long: `${lat}, ${lng}` });
              setPending(null);
            }} className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white">ใช้พิกัดนี้</button>
          </div>
        </ModalDialog>,
        document.body,
      )}
      {parsedCoords && (
        <div className="sm:col-span-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-1.5 text-xs">
            <span className="font-semibold text-slate-700">ตรวจสอบหมุดที่ตั้งศูนย์</span>
            <a
              href={`https://www.google.com/maps?q=${parsedCoords.lat},${parsedCoords.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-blue-700 hover:underline"
            >
              เปิดดูใน Google Maps ↗
            </a>
          </div>
          <CoordinateMap coords={parsedCoords} />
        </div>
      )}
    </div>
  );
}

function CoordinateMap({ coords: { lat, lng }, expanded = false }: {
  coords: { lat: number; lng: number };
  expanded?: boolean;
}) {
  const bounds = [lng - 0.004, lat - 0.003, lng + 0.004, lat + 0.003].join(',');
  const query = new URLSearchParams({ bbox: bounds, layer: 'mapnik', marker: `${lat},${lng}` });

  return (
    <iframe
      title="แผนที่หมุดที่ตั้งศูนย์"
      className={`block w-full border-0 ${expanded ? 'h-[clamp(14rem,48dvh,28rem)] rounded-xl' : 'h-52'}`}
      src={`https://www.openstreetmap.org/export/embed.html?${query}`}
    />
  );
}
