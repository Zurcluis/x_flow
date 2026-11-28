"use client";

export default function WebsiteAdminError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center space-y-4">
      <h2 className="text-lg font-semibold text-[#f1ede5]">
        Não foi possível carregar o Gestor do Site
      </h2>
      <p className="max-w-md text-xs text-[#8a9092]">{error.message}</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-md bg-[#d3a548] px-4 py-2 text-xs font-semibold text-[#0b0d0e]"
      >
        Tentar novamente
      </button>
    </div>
  );
}
