export default function ConcertStage() {
  return (
    <div className="noxara-glass overflow-hidden rounded-2xl">
      <div className="border-b border-[#20d7ff]/40 bg-gradient-to-l from-[#20d7ff]/20 via-[#f24aa7]/20 to-[#8d4cff]/20 p-5 text-center text-sm font-black tracking-[0.35em] text-white">
        STAGE
      </div>
      <div className="space-y-4 p-6">
        <Zone label="Fan Pit" className="mx-auto w-[92%] border-[#20d7ff] bg-[#20d7ff]/10 text-cyan-100" />
        <Zone label="VIP" className="mx-auto w-[82%] border-[#8d4cff] bg-[#8d4cff]/12 text-purple-100" />
        <Zone label="Regular" className="mx-auto w-[72%] border-[#f24aa7] bg-[#f24aa7]/12 text-pink-100" />
      </div>
    </div>
  );
}

function Zone({ label, className }) {
  return <div className={`flex h-24 items-center justify-center rounded-lg border font-black ${className}`}>{label}</div>;
}
