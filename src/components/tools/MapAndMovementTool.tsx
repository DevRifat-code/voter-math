import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, PlusCircle } from 'lucide-react';
import type { MapPinRecord, MapPinType, MovementRecord } from '../../types/app';
import { addMapPin, addMovement, fetchMyCollection } from '../../lib/db';
import { toBengaliDigits } from '../../utils/electionMath';

const PIN_LABELS: Record<MapPinType, { label: string; color: string }> = {
  para: { label: 'পাড়া', color: '#006A4E' },
  house: { label: 'বাড়ি', color: '#0F766E' },
  promise: { label: 'প্রতিশ্রুতির স্থান', color: '#D32F2F' },
  meeting: { label: 'উঠান বৈঠক', color: '#F2A900' },
  center: { label: 'ভোটকেন্দ্র', color: '#1D4ED8' },
  worker: { label: 'কর্মীর এলাকা', color: '#6D28D9' },
};

const DEFAULT_CENTER: [number, number] = [25.7985, 88.4585]; // Setabganj / Dinajpur

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

export function MapAndMovementTool({ ownerUid }: { ownerUid: string }) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [pins, setPins] = useState<MapPinRecord[]>([]);
  const [moves, setMoves] = useState<MovementRecord[]>([]);
  const [pickedCoords, setPickedCoords] = useState<[number, number]>(DEFAULT_CENTER);
  const [areaQuery, setAreaQuery] = useState('');
  const [pinForm, setPinForm] = useState({ title: '', type: 'promise' as MapPinType, para: '', note: '', status: 'pending' });
  const [moveForm, setMoveForm] = useState({ date: new Date().toISOString().slice(0, 10), place: '', para: '', metWith: '', result: '', nextStep: '' });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    const [p, m] = await Promise.all([
      fetchMyCollection<MapPinRecord>('mapPins', ownerUid, 200),
      fetchMyCollection<MovementRecord>('movements', ownerUid, 200),
    ]);
    setPins(p);
    setMoves(m);
  };

  useEffect(() => {
    load();
  }, [ownerUid]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView(DEFAULT_CENTER, 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setPickedCoords([Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))]);
      setStatusMsg(`নতুন পিনের অবস্থান বাছাই হয়েছে: ${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!layerRef.current) return;
    layerRef.current.clearLayers();
    pins.forEach((pin) => {
      const color =
        pin.type === 'promise'
          ? pin.status === 'done'
            ? '#16A34A'
            : pin.status === 'ongoing'
              ? '#F2A900'
              : '#D32F2F'
          : PIN_LABELS[pin.type]?.color || '#006A4E';

      L.circleMarker([pin.lat, pin.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      })
        .bindPopup(`<strong>${pin.title}</strong><br/>${PIN_LABELS[pin.type]?.label || ''} ${pin.para ? `· ${pin.para}` : ''}`)
        .addTo(layerRef.current!);
    });
  }, [pins]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('এই ডিভাইসে GPS সুবিধা পাওয়া যায়নি।');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setPickedCoords(coords);
        mapRef.current?.setView(coords, 16);
        setStatusMsg('আপনার বর্তমান GPS অবস্থানে ম্যাপ সরানো হয়েছে।');
      },
      () => setStatusMsg('GPS অনুমতি চালু করুন।'),
    );
  };

  const handleSearchArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaQuery.trim()) return;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(areaQuery + ' Bangladesh')}`);
      const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      if (data[0]) {
        const coords: [number, number] = [Number(data[0].lat), Number(data[0].lon)];
        setPickedCoords(coords);
        mapRef.current?.setView(coords, 15);
        setStatusMsg(`খুঁজে পাওয়া গেছে: ${data[0].display_name.slice(0, 60)}`);
      } else {
        setStatusMsg('জায়গাটি খুঁজে পাওয়া যায়নি — ম্যাপে সরাসরি ক্লিক করুন।');
      }
    } catch {
      setStatusMsg('এলাকা খোঁজা যায়নি — ম্যাপে সরাসরি ক্লিক করে অবস্থান দিন।');
    }
  };

  const handleAddPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinForm.title.trim()) return;
    await addMapPin(ownerUid, {
      ...pinForm,
      lat: pickedCoords[0],
      lng: pickedCoords[1],
    });
    setPinForm({ ...pinForm, title: '', note: '' });
    setStatusMsg('ম্যাপে পিন যোগ করা হয়েছে।');
    load();
  };

  const handleAddMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveForm.place.trim() || !moveForm.para.trim()) return;
    await addMovement(ownerUid, moveForm);
    setMoveForm({ ...moveForm, place: '', metWith: '', result: '', nextStep: '' });
    load();
  };

  const coverage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of moves) counts.set(m.para, (counts.get(m.para) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [moves]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
            <MapPin className="w-6 h-6" /> ডিজিটাল ম্যাপ ও মুভমেন্ট
          </h2>
          <button type="button" onClick={handleUseGps} className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2 min-h-[40px] inline-flex items-center gap-1.5 text-sm cursor-pointer">
            <Navigation className="w-4 h-4" /> আমার GPS এলাকা
          </button>
        </div>
        <form onSubmit={handleSearchArea} className="flex gap-2">
          <input value={areaQuery} onChange={(e) => setAreaQuery(e.target.value)} placeholder="ইউনিয়ন / বাজার / গ্রামের নাম লিখুন (যেমন: সেতাবগঞ্জ)" className={inputCls} />
          <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-5 min-h-[44px] whitespace-nowrap cursor-pointer">খুঁজুন</button>
        </form>
        {statusMsg && <p className="text-xs font-semibold text-[#006A4E] dark:text-[#19C37D]">{statusMsg}</p>}
      </div>

      {/* Leaflet OpenStreetMap Canvas */}
      <div className="rounded-3xl overflow-hidden border border-[#DCE6DE] dark:border-[#214738] shadow-sm bg-white dark:bg-[#122B21]">
        <div ref={mapElRef} className="w-full h-[360px] sm:h-[420px]" />
        <div className="p-3 flex flex-wrap gap-3 text-xs bg-[#FFF8EC] dark:bg-[#0B1F17]">
          {Object.entries(PIN_LABELS).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: v.color }} />
              {v.label}
            </span>
          ))}
        </div>
      </div>

      {/* Add Pin Form */}
      <form onSubmit={handleAddPin} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="font-bold text-lg flex items-center gap-2">
          <PlusCircle className="w-5 h-5 text-[#006A4E]" /> ম্যাপে পিন বসান (ম্যাপে ক্লিক করে অবস্থান নিন)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required value={pinForm.title} onChange={(e) => setPinForm({ ...pinForm, title: e.target.value })} placeholder="পিনের নাম *" className={inputCls} />
          <input value={pinForm.para} onChange={(e) => setPinForm({ ...pinForm, para: e.target.value })} placeholder="পাড়া" className={inputCls} />
          <select value={pinForm.type} onChange={(e) => setPinForm({ ...pinForm, type: e.target.value as MapPinType })} className={inputCls}>
            {Object.entries(PIN_LABELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select value={pinForm.status} onChange={(e) => setPinForm({ ...pinForm, status: e.target.value })} className={inputCls}>
            <option value="pending">বাকি / জরুরি (লাল)</option>
            <option value="ongoing">চলমান (হলুদ)</option>
            <option value="done">সম্পন্ন (সবুজ)</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
            অবস্থান: {pickedCoords[0].toFixed(4)}, {pickedCoords[1].toFixed(4)}
          </span>
          <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
            পিন সেভ করুন
          </button>
        </div>
      </form>

      {/* Movement Log & Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleAddMove} className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <h3 className="font-bold text-lg">মুভমেন্ট লগ যোগ করুন</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="date" value={moveForm.date} onChange={(e) => setMoveForm({ ...moveForm, date: e.target.value })} className={inputCls} />
            <input required value={moveForm.para} onChange={(e) => setMoveForm({ ...moveForm, para: e.target.value })} placeholder="পাড়া *" className={inputCls} />
            <input required value={moveForm.place} onChange={(e) => setMoveForm({ ...moveForm, place: e.target.value })} placeholder="কোথায় গিয়েছেন *" className={inputCls} />
            <input value={moveForm.metWith} onChange={(e) => setMoveForm({ ...moveForm, metWith: e.target.value })} placeholder="কার সাথে দেখা" className={inputCls} />
            <input value={moveForm.result} onChange={(e) => setMoveForm({ ...moveForm, result: e.target.value })} placeholder="ফলাফল" className={inputCls} />
            <input value={moveForm.nextStep} onChange={(e) => setMoveForm({ ...moveForm, nextStep: e.target.value })} placeholder="পরের কাজ" className={inputCls} />
          </div>
          <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
            লগ সেভ করুন
          </button>
        </form>

        <div className="lg:col-span-5 rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] p-5 space-y-3">
          <h3 className="font-extrabold text-lg text-[#006A4E] dark:text-[#19C37D]">পাড়া কভারেজ হিসাব</h3>
          {coverage.length === 0 ? (
            <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">এখনো কোনো ভিজিট লগ নেই।</p>
          ) : (
            <div className="space-y-2">
              {coverage.map(([para, cnt]) => (
                <div key={para} className="rounded-xl bg-white dark:bg-[#122B21] px-3.5 py-2 flex items-center justify-between text-sm font-bold">
                  <span>{para}</span>
                  <span className="text-[#006A4E] dark:text-[#19C37D] tabular-nums">{toBengaliDigits(cnt)} বার</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {moves.length > 0 && (
        <div className="space-y-2.5">
          {moves.map((m) => (
            <div key={m.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="font-bold text-base">{m.place} <span className="text-xs font-normal text-[#555555] dark:text-[#B6C7BE]">· {m.para} · {m.date}</span></p>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">
                দেখা: {m.metWith || '—'} · ফলাফল: {m.result || '—'} · পরের কাজ: {m.nextStep || '—'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
