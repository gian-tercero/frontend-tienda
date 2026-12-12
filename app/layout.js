import "./globals.css";

export const metadata = {
  title: "MiTienda | Carrito de compras",
  description: "Tienda virtual - Laboratorio 14",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
