/* TOIUU-1: một kiểu tab cho mọi màn (gạch chân, cao ≥ 44px khi chạm) — trước đây nơi gạch chân, nơi nút xanh */
export const tbC = (on: boolean) => `inline-flex items-center justify-center gap-1 h-9 touch-44 max-sm:min-w-11 px-2 border-b-2 text-[13px] whitespace-nowrap cursor-pointer flex-none ${on ? 'border-primary text-soft-ink font-bold' : 'border-transparent text-muted hover:text-fg'}`;
