/** Logotipo "Conversa que vira nota": balão branco com linhas da nota e check dourado. */
export function Logo({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" role="img" aria-label="Nota Fiscal Já">
      <rect width="64" height="64" rx="14" fill="#1B3A6B" />
      <path d="M14 14h36a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H28l-10 8v-8h-4a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z" fill="#fff" />
      <rect x="17" y="22" width="22" height="3" rx="1.5" fill="#1B3A6B" opacity=".75" />
      <rect x="17" y="29" width="16" height="3" rx="1.5" fill="#1B3A6B" opacity=".5" />
      <circle cx="44" cy="34" r="7" fill="#C9A24A" />
      <path d="M40.8 34.2l2.2 2.2 4.2-4.4" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
