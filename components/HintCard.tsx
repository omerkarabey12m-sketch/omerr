"use client";

type Props = {
  index: number;
  price: number;
  text: string | null;
  balance: number;
  disabled: boolean;
  onBuy: () => void;
};

export default function HintCard({ index, price, text, balance, disabled, onBuy }: Props) {
  const unlocked = text !== null;
  const canAfford = balance >= price;

  return (
    <div className="hint-card p-4 flex flex-col gap-2 min-h-[120px]">
      <span className="text-xs text-gray-400">İpucu #{index}</span>
      {unlocked ? (
        <p className="text-sm font-medium flex-1">{text}</p>
      ) : (
        <>
          <p className="flex-1 text-sm text-gray-500">Kilitli</p>
          <button
            onClick={onBuy}
            disabled={disabled || !canAfford}
            className="btn-primary rounded-lg py-2 text-sm font-bold disabled:opacity-40"
          >
            Aç · {price} TL
          </button>
        </>
      )}
    </div>
  );
}
