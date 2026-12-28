import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./experience.css";
import "./movimento.css";
import "./treino.css";
import "./acesso.css";
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover"};
export const metadata: Metadata = {
  title: "Tribo do Corpo Academia | Gestão e desempenho",
  description: "Tribo do Corpo Academia: avaliações físicas, treinos, Clube VIP e acompanhamento dos alunos.",
  icons: { icon: "/tribo-do-corpo.webp" },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
