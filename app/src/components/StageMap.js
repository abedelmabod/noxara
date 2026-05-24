export default function StageMap() {
  return (
    <div className="w-full py-10">
      <h3 className="mb-8 text-center text-xl font-black text-neutral-200">خريطة مناطق الحفل</h3>
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3">
        <div className="flex h-16 w-full items-center justify-center border-b-4 border-[#20d7ff] bg-white/10 font-black text-cyan-200">
          المسرح
        </div>
        <Zone label="Fan Pit" className="w-[92%] border-[#20d7ff] bg-[#20d7ff]/10 text-cyan-100" />
        <Zone label="VIP" className="w-[82%] border-[#8d4cff] bg-[#8d4cff]/12 text-purple-100" />
        <Zone label="Regular" className="w-[72%] border-[#f24aa7] bg-[#f24aa7]/12 text-pink-100" />
      </div>
    </div>
  );
}

function Zone({ label, className }) {
  return <div className={`flex h-20 items-center justify-center rounded-lg border font-black ${className}`}>{label}</div>;
}
