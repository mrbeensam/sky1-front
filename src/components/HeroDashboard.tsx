import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Package, TrendingUp, MapPin, Clock, CheckCircle, ArrowUpRight, Ship, Plane, Truck } from 'lucide-react';
import { useCountUp } from '../hooks/useCountUp';

const shipmentCards = [
  { id: 'SB-28491', origin: 'Mumbai', dest: 'Rotterdam', status: 'In Transit', progress: 72, icon: Ship, eta: '3 days', type: 'FCL' },
  { id: 'SB-28492', origin: 'Chennai', dest: 'Singapore', status: 'Delivered', progress: 100, icon: Ship, eta: 'Arrived', type: 'LCL' },
  { id: 'SB-28493', origin: 'Delhi', dest: 'Dubai', status: 'Loading', progress: 25, icon: Plane, eta: '5 days', type: 'Air' },
];

const graphData = [35, 52, 48, 65, 58, 72, 68, 85, 78, 92, 88, 95];

function MiniGraph({ data, delay }: { data: number[]; delay: number }) {
  const max = Math.max(...data);
  const points = data.map((v, i) => `${(i / (data.length - 1)) * 200},${60 - (v / max) * 55}`).join(' ');

  return (
    <motion.svg
      viewBox="0 0 200 65"
      className="w-full h-16"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: delay + 0.5, duration: 0.6 }}
    >
      <defs>
        <linearGradient id="graphGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.polygon
        points={`0,65 ${points} 200,65`}
        fill="url(#graphGrad)"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: delay + 0.8, duration: 1 }}
      />
      <motion.polyline
        points={points}
        fill="none"
        stroke="#0ea5e9"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: delay + 0.6, duration: 1.5, ease: 'easeOut' }}
      />
    </motion.svg>
  );
}

function ShipmentCard({ card, index }: { card: typeof shipmentCards[0]; index: number }) {
  const Icon = card.icon;
  const statusColor = card.status === 'Delivered' ? 'text-emerald-500' : card.status === 'In Transit' ? 'text-ocean-500' : 'text-amber-500';
  const barColor = card.status === 'Delivered' ? 'bg-emerald-500' : card.status === 'In Transit' ? 'bg-ocean-500' : 'bg-amber-500';

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.3 + index * 0.15, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -2, transition: { duration: 0.2 } }}
      className="bg-white/80 dark:bg-navy-800/80 backdrop-blur-lg rounded-2xl p-4 border border-navy-100 dark:border-white/5 shadow-sm hover:shadow-lg transition-shadow cursor-default"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-ocean-50 dark:bg-ocean-500/10 flex items-center justify-center">
            <Icon className="w-4.5 h-4.5 text-ocean-500" />
          </div>
          <div>
            <p className="text-xs font-bold text-navy-900 dark:text-white">{card.id}</p>
            <p className="text-[10px] text-navy-500 dark:text-navy-400">{card.type} Shipment</p>
          </div>
        </div>
        <span className={`text-[10px] font-semibold ${statusColor} flex items-center gap-1`}>
          {card.status === 'Delivered' && <CheckCircle className="w-3 h-3" />}
          {card.status}
        </span>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-navy-600 dark:text-navy-300 mb-3">
        <MapPin className="w-3 h-3 text-ocean-500 shrink-0" />
        <span className="font-medium">{card.origin}</span>
        <span className="flex-1 border-b border-dashed border-navy-200 dark:border-navy-700" />
        <span className="font-medium">{card.dest}</span>
      </div>

      <div className="relative h-1.5 bg-navy-100 dark:bg-navy-700 rounded-full overflow-hidden">
        <motion.div
          className={`absolute left-0 top-0 h-full rounded-full ${barColor}`}
          initial={{ width: 0 }}
          animate={{ width: `${card.progress}%` }}
          transition={{ delay: 0.6 + index * 0.15, duration: 1.2, ease: 'easeOut' }}
        />
      </div>
      <div className="flex items-center justify-between mt-2">
        <span className="text-[10px] text-navy-500 dark:text-navy-400">
          <Clock className="w-3 h-3 inline mr-0.5 -mt-px" /> ETA: {card.eta}
        </span>
        <span className="text-[10px] font-semibold text-navy-700 dark:text-navy-200">{card.progress}%</span>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value, suffix, trend, icon: Icon, delay }: {
  label: string; value: number; suffix?: string; trend: string; icon: React.ComponentType<{ className?: string }>; delay: number;
}) {
  const count = useCountUp(value, 2000, true);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="bg-white/80 dark:bg-navy-800/80 backdrop-blur-lg rounded-2xl p-4 border border-navy-100 dark:border-white/5"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="w-8 h-8 rounded-lg bg-ocean-50 dark:bg-ocean-500/10 flex items-center justify-center">
          <Icon className="w-4 h-4 text-ocean-500" />
        </div>
        <span className="text-[10px] font-semibold text-emerald-500 flex items-center gap-0.5">
          <ArrowUpRight className="w-3 h-3" /> {trend}
        </span>
      </div>
      <p className="text-2xl font-bold text-navy-900 dark:text-white font-display">
        {count.toLocaleString()}{suffix}
      </p>
      <p className="text-[11px] text-navy-500 dark:text-navy-400 mt-0.5">{label}</p>
    </motion.div>
  );
}

export default function HeroDashboard() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const handleMouse = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      setMousePos({
        x: ((e.clientX - rect.left) / rect.width - 0.5) * 10,
        y: ((e.clientY - rect.top) / rect.height - 0.5) * 10,
      });
    };

    window.addEventListener('mousemove', handleMouse, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouse);
  }, []);

  return (
    <div ref={containerRef} className="relative w-full max-w-5xl mx-auto">
      <motion.div
        style={{ transform: `perspective(1200px) rotateY(${mousePos.x * 0.3}deg) rotateX(${-mousePos.y * 0.3}deg)` }}
        className="relative"
      >
        {/* Dashboard frame */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 40 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="relative bg-white/50 dark:bg-navy-900/40 backdrop-blur-2xl rounded-3xl border border-navy-200/50 dark:border-white/5 p-5 md:p-6 shadow-2xl shadow-navy-900/10 dark:shadow-black/30"
        >
          {/* Top bar */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="flex items-center justify-between mb-5"
          >
            <div>
              <h3 className="text-sm font-bold text-navy-900 dark:text-white">Shipment Dashboard</h3>
              <p className="text-[11px] text-navy-500 dark:text-navy-400">Demo &middot; Real-time overview</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse-slow" />
                Live
              </span>
            </div>
          </motion.div>

          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <StatCard label="Active Shipments" value={284} trend="+12%" icon={Package} delay={0.3} />
            <StatCard label="On-Time Rate" value={97} suffix="%" trend="+3%" icon={TrendingUp} delay={0.4} />
            <StatCard label="Routes Active" value={42} trend="+5" icon={MapPin} delay={0.5} />
            <StatCard label="Avg Transit (days)" value={14} trend="-2d" icon={Clock} delay={0.6} />
          </div>

          {/* Main content */}
          <div className="grid md:grid-cols-5 gap-4">
            {/* Shipment cards */}
            <div className="md:col-span-3 space-y-3">
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-xs font-semibold text-navy-700 dark:text-navy-300 mb-2"
              >
                Recent Shipments
              </motion.p>
              {shipmentCards.map((card, i) => (
                <ShipmentCard key={card.id} card={card} index={i} />
              ))}
            </div>

            {/* Performance panel */}
            <div className="md:col-span-2 space-y-3">
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-xs font-semibold text-navy-700 dark:text-navy-300 mb-2"
              >
                Performance
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.6 }}
                className="bg-white/80 dark:bg-navy-800/80 backdrop-blur-lg rounded-2xl p-4 border border-navy-100 dark:border-white/5"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-navy-700 dark:text-navy-200">Delivery Volume</span>
                  <span className="text-[10px] text-navy-500 dark:text-navy-400">Last 12 months</span>
                </div>
                <MiniGraph data={graphData} delay={0.5} />
              </motion.div>

              {/* Route visualization */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7, duration: 0.6 }}
                className="bg-white/80 dark:bg-navy-800/80 backdrop-blur-lg rounded-2xl p-4 border border-navy-100 dark:border-white/5"
              >
                <span className="text-[11px] font-semibold text-navy-700 dark:text-navy-200 block mb-3">Top Routes</span>
                {[
                  { from: 'Mumbai', to: 'Rotterdam', vol: '32%' },
                  { from: 'Chennai', to: 'Singapore', vol: '24%' },
                  { from: 'Nhava Sheva', to: 'Hamburg', vol: '18%' },
                ].map((route, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.9 + i * 0.1, duration: 0.4 }}
                    className="flex items-center gap-2 py-1.5 text-[11px]"
                  >
                    <Ship className="w-3.5 h-3.5 text-ocean-400 shrink-0" />
                    <span className="text-navy-700 dark:text-navy-200 font-medium">{route.from}</span>
                    <span className="flex-1 border-b border-dashed border-navy-200 dark:border-navy-700" />
                    <span className="text-navy-700 dark:text-navy-200 font-medium">{route.to}</span>
                    <span className="ml-2 px-2 py-0.5 rounded-full bg-ocean-50 dark:bg-ocean-500/10 text-ocean-600 dark:text-ocean-400 text-[10px] font-semibold">
                      {route.vol}
                    </span>
                  </motion.div>
                ))}
              </motion.div>

              {/* Vehicle status */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.9, duration: 0.6 }}
                className="bg-white/80 dark:bg-navy-800/80 backdrop-blur-lg rounded-2xl p-4 border border-navy-100 dark:border-white/5"
              >
                <span className="text-[11px] font-semibold text-navy-700 dark:text-navy-200 block mb-3">Fleet Status</span>
                <div className="flex items-center justify-between gap-2">
                  {[
                    { icon: Ship, label: 'Sea', count: 18 },
                    { icon: Plane, label: 'Air', count: 6 },
                    { icon: Truck, label: 'Road', count: 24 },
                  ].map(({ icon: FIcon, label, count }, i) => (
                    <motion.div
                      key={label}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 1.1 + i * 0.1, duration: 0.4 }}
                      className="flex-1 text-center py-2 rounded-xl bg-navy-50 dark:bg-navy-700/50"
                    >
                      <FIcon className="w-4 h-4 text-ocean-500 mx-auto mb-1" />
                      <p className="text-sm font-bold text-navy-900 dark:text-white">{count}</p>
                      <p className="text-[9px] text-navy-500 dark:text-navy-400">{label}</p>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </div>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            transition={{ delay: 1.2 }}
            className="text-center text-[9px] text-navy-400 dark:text-navy-600 mt-4"
          >
            Dashboard data shown for demonstration purposes only
          </motion.p>
        </motion.div>
      </motion.div>
    </div>
  );
}
