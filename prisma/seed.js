/* eslint-disable @typescript-eslint/no-require-imports */
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const initialProducts = [
  {
    title: "AI Accelerated Code Companion License",
    slug: "ai-code-companion-license",
    description: "Annual subscription to advanced autonomous agent pairing: real-time linting, architectural refactoring, and automated test generation.",
    features: [
      "Context-aware codebase indexing",
      "Sub-second intelligent code completion",
      "Zero data retention security tier",
      "Direct IDE plugin support (VSCode, JetBrains)",
    ],
    price: 249,
    currency: "INR",
    badge: "Popular",
    category: "Software",
    imageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
  {
    title: "DevStream 4K Ultra Webcam",
    slug: "devstream-4k-webcam",
    description: "Sony STARVIS 2 sensor powered studio camera with ultra-fast autofocus, AI framing, and dual noise-canceling microphones.",
    features: [
      "Sony STARVIS 2 CMOS sensor",
      "Native 4K 60FPS video HDR capture",
      "AI subject tracking & auto white-balance",
      "Physical magnetic privacy shutter",
    ],
    price: 399,
    currency: "INR",
    badge: "New Release",
    category: "Hardware",
    imageUrl: "https://images.unsplash.com/photo-1588702547919-26089e690ecc?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
  {
    title: "OmniHub Pro 14-in-1 Thunderbolt Dock",
    slug: "omnihub-pro-thunderbolt-dock",
    description: "Single-cable 40Gbps Thunderbolt 4 powerhouse dock driving dual 4K 120Hz displays with 100W Power Delivery.",
    features: [
      "Dual 4K @ 120Hz or single 8K output",
      "100W high-speed host device charging",
      "2.5Gbps high-throughput Ethernet port",
      "Ultra-fast UHS-II SD/MicroSD readers",
    ],
    price: 349,
    currency: "INR",
    badge: "Essential",
    category: "Accessories",
    imageUrl: "https://images.unsplash.com/photo-1544652478-6653e09f18a2?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
  {
    title: "ErgoDesk Carbon Electric Desk",
    slug: "ergodesk-carbon-desk",
    description: "Dual-motor motorized standing desk with forged carbon-fiber tabletop, anti-collision sensor, and 4 memory presets.",
    features: [
      "Quiet dual motor with 120kg load rating",
      "Forged carbon-fiber textured ergonomic top",
      "Integrated under-desk wire routing bay",
      "Touch screen preset controller",
    ],
    price: 1299,
    currency: "INR",
    badge: "Premium Gear",
    category: "Furniture",
    imageUrl: "https://images.unsplash.com/photo-1595515106969-1ce29566ff1c?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
  {
    title: "CloudDeploy Pro Lifetime Access",
    slug: "clouddeploy-pro-lifetime",
    description: "Enterprise zero-downtime deployment engine with instant container rollouts, automated SSL, and real-time observability.",
    features: [
      "Unlimited production builds & deployments",
      "Multi-region edge network distribution",
      "Automated SSL certificate provisioning",
      "Priority SLA & dedicated engineering support",
    ],
    price: 899,
    currency: "INR",
    badge: "Developer Pick",
    category: "Software",
    imageUrl: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
  {
    title: "ApexKey Studio Mechanical Keyboard",
    slug: "apexkey-studio-keyboard",
    description: "Aircraft-grade CNC aluminum wireless mechanical keyboard with hot-swappable switches and custom sound dampening.",
    features: [
      "Gasket mounted CNC aluminum body",
      "Triple connectivity: 2.4GHz, BT 5.2, USB-C",
      "Per-key south-facing RGB & OLED status display",
      "Factory lubed linear switches",
    ],
    price: 499,
    currency: "INR",
    badge: "Bestseller",
    category: "Hardware",
    imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80",
    inStock: true,
  },
];

async function main() {
  console.log("Starting database seed with high-res photography...");

  // 1. Seed Admin User
  const adminEmail = "admin@apexvault.com";
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    const hashedPassword = await bcrypt.hash("admin123", 10);
    admin = await prisma.user.create({
      data: {
        name: "PaymentHub Administrator",
        email: adminEmail,
        password: hashedPassword,
        role: "admin",
        emailVerifiedAt: new Date(),
      },
    });
    console.log(`✓ Admin user created: ${adminEmail}`);
  } else if (!admin.emailVerifiedAt) {
    await prisma.user.update({
      where: { id: admin.id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  // 2. Seed Demo User
  const userEmail = "user@apexvault.com";
  let user = await prisma.user.findUnique({ where: { email: userEmail } });
  if (!user) {
    const hashedPassword = await bcrypt.hash("user123", 10);
    user = await prisma.user.create({
      data: {
        name: "Sahil Developer",
        email: userEmail,
        password: hashedPassword,
        role: "user",
        emailVerifiedAt: new Date(),
      },
    });
    console.log(`✓ Demo user created: ${userEmail}`);
  } else if (!user.emailVerifiedAt) {
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  // 3. Upsert All 6 Products with Accurate Details
  for (const prod of initialProducts) {
    await prisma.product.upsert({
      where: { slug: prod.slug },
      update: prod,
      create: prod,
    });
    console.log(`✓ Upserted product: ${prod.title}`);
  }

  console.log("Database seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
