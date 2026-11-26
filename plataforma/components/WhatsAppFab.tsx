// Botão flutuante (FAB) de atendimento por WhatsApp do Processo Seletivo 2027.
//
// É um Server Component puro: apenas um <a> + expansão do rótulo por CSS group-hover
// (sem "use client", sem estado, sem JS no cliente). No desktop, o hover revela o
// rótulo "Fale no WhatsApp"; no mobile (sem hover) mostra só o ícone.
//
// O número e a mensagem vêm de envs públicas (embutidas em build-time), com fallback
// para o número real do canal — mesmo padrão dos IDs de tracking em app/layout.tsx.

import WhatsAppIcon from "./icons/WhatsAppIcon";

// Número do canal de atendimento (WhatsApp Cloud API), somente dígitos, com DDI.
export const WHATSAPP_NUMERO =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMERO ?? "5521988681178";
// Mensagem pré-preenchida ao abrir a conversa.
const MENSAGEM =
  process.env.NEXT_PUBLIC_WHATSAPP_MENSAGEM ??
  "Olá! Gostaria de informações sobre o Processo Seletivo 2027 do Colégio Santo Agostinho (Leblon).";

export default function WhatsAppFab() {
  const href = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(MENSAGEM)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar no WhatsApp — Processo Seletivo 2027"
      className="group fixed bottom-5 right-5 z-50 flex items-center rounded-full bg-whatsapp text-white shadow-lg transition hover:bg-whatsapp-escuro motion-safe:hover:scale-[1.03]"
    >
      <span className="grid h-14 w-14 shrink-0 place-items-center">
        <WhatsAppIcon className="h-7 w-7" />
      </span>
      <span className="max-w-0 overflow-hidden whitespace-nowrap font-display text-sm font-semibold uppercase tracking-wide transition-all duration-300 group-hover:max-w-[12rem] group-hover:pr-5">
        Fale no WhatsApp
      </span>
    </a>
  );
}
