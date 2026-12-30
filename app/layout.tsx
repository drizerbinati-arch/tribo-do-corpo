import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./experience.css";
import "./movimento.css";
import "./treino.css";
import "./acesso.css";
import "./portal-pwa.css";
import "./evolution.css";
import "./rewards.css";
import "./passkeys.css";
import "./pay-access.css";
import "./suite.css";
import "./design-system.css";
import "./floor.css";
import "./studio.css";
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#211c1d"};
export const metadata: Metadata = {
  title: "Tribo do Corpo Academia | Gestão e desempenho",
  description: "Tribo do Corpo Academia: avaliações físicas, treinos, Clube VIP e acompanhamento dos alunos.",
  icons: { icon: "/pwa/icon-192.png", apple: "/pwa/icon-180.png" },
  appleWebApp:{capable:true,statusBarStyle:"default",title:"Tribo do Corpo"},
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
