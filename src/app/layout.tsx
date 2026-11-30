import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { CustomerNotificationProvider } from "@/context/CustomerNotificationContext";
import { ToastProvider } from "@/context/ToastContext";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "PaymentHub | Premium Tech & Seamless Payments",
  description: "Discover cutting-edge technology products and checkout securely with PaymentHub.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased light" style={{ colorScheme: "light", backgroundColor: "#f8fafc" }}>
      <body
        className="min-h-full flex flex-col bg-[#f8fafc] text-slate-900 selection:bg-blue-500/20 selection:text-blue-700"
        style={{ colorScheme: "light", backgroundColor: "#f8fafc", color: "#0f172a" }}
      >
        <ToastProvider>
          <AuthProvider>
            <CustomerNotificationProvider>
              <CartProvider>
                <Suspense fallback={<div className="h-16 border-b border-slate-100 bg-white" />}>
                  <Navbar />
                </Suspense>
                <main className="flex-1 bg-[#f8fafc]" style={{ backgroundColor: "#f8fafc" }}>
                  {children}
                </main>
                <Footer />
              </CartProvider>
            </CustomerNotificationProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
