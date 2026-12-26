import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Peaceful Paws CRM (MySQL)...');

  // 1. Seed Branch Locations (idempotent upsert)
  const locations = [
    {
      id: 'LOC-1',
      name: 'South Peaceful Haven (HQ)',
      code: 'SPH-SOUTH',
      address: 'Plot 45, Green Valley Sector 12, South Region, City',
      phone: '+91 98765 00001',
      totalPlots: 60,
      occupiedPlots: 3,
      availablePlots: 57,
      supportedServices: ['BURIAL', 'CREMATION'],
    },
    {
      id: 'LOC-2',
      name: 'North Paws Memorial Park',
      code: 'NPM-NORTH',
      address: 'Survey 102, Lake Road, North District, City',
      phone: '+91 98765 00002',
      totalPlots: 40,
      occupiedPlots: 1,
      availablePlots: 39,
      supportedServices: ['BURIAL'],
    },
    {
      id: 'LOC-3',
      name: 'East Tranquil Pet Crematorium',
      code: 'ETP-EAST',
      address: 'Highway 4, East Bypass Zone, City',
      phone: '+91 98765 00003',
      totalPlots: 0,
      occupiedPlots: 0,
      availablePlots: 0,
      supportedServices: ['CREMATION'],
    },
  ];

  for (const loc of locations) {
    await prisma.location.upsert({
      where: { id: loc.id },
      update: {},
      create: loc,
    });
  }

  // 2. Seed Services
  const services = [
    {
      id: 'SRV-101',
      name: 'Standard Burial Plot Service',
      description: 'Ground preparation, grave digging, basic casket lining, and burial ceremony.',
      price: 8000,
      category: 'BURIAL' as const,
      isSubscription: false,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'SRV-102',
      name: '1-Year Pet Name Plate Subscription',
      description: 'Custom engraved metal name plate with tamper-evident QR code tag. Valid for 1 year.',
      price: 5000,
      category: 'NAME_PLATE' as const,
      isSubscription: true,
      subscriptionYears: 1,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'SRV-103',
      name: 'Individual Cremation & Urn',
      description: 'Private cremation with ceramic keepsake urn.',
      price: 9500,
      category: 'CREMATION' as const,
      isSubscription: false,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'SRV-104',
      name: 'Annual Grave Maintenance & Flowers',
      description: 'Bi-monthly cleaning, fresh flower placement, and grass trimming for 1 year.',
      price: 3000,
      category: 'MAINTENANCE' as const,
      isSubscription: true,
      subscriptionYears: 1,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'SRV-105',
      name: 'Premium Teakwood Casket Upgrade',
      description: 'Handcrafted teakwood casket with velvet lining.',
      price: 4500,
      category: 'ADDON' as const,
      isSubscription: false,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
  ];

  for (const srv of services) {
    await prisma.serviceItem.upsert({
      where: { id: srv.id },
      update: {},
      create: srv,
    });
  }

  // 3. Seed Combo Packages
  const combos = [
    {
      id: 'CMB-001',
      packageName: 'Standard Burial + 1-Year Name Plate Combo',
      description:
        'Includes Ground Burial Plot Service (₹8,000) + 1-Year Scannable Name Plate Subscription (₹5,000).',
      bundledServiceIds: ['SRV-101', 'SRV-102'],
      totalOriginalPrice: 13000,
      comboPrice: 11500,
      savings: 1500,
      includesNamePlate: true,
      category: 'BURIAL' as const,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'CMB-002',
      packageName: 'VIP Memorial Shrine & Teak Casket Package',
      description:
        'Includes Burial Service (₹8,000) + Name Plate (₹5,000) + Teak Casket (₹4,500) + 1-Yr Maintenance (₹3,000).',
      bundledServiceIds: ['SRV-101', 'SRV-102', 'SRV-104', 'SRV-105'],
      totalOriginalPrice: 20500,
      comboPrice: 17500,
      savings: 3000,
      includesNamePlate: true,
      category: 'BURIAL' as const,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
    {
      id: 'CMB-003',
      packageName: 'Eco Cremation & Memory Urn Package',
      description: 'Private cremation service (₹9,500) + Custom Memory Name Plate (₹5,000).',
      bundledServiceIds: ['SRV-103', 'SRV-102'],
      totalOriginalPrice: 14500,
      comboPrice: 13000,
      savings: 1500,
      includesNamePlate: true,
      category: 'CREMATION' as const,
      active: true,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    },
  ];

  for (const cmb of combos) {
    await prisma.comboPackage.upsert({
      where: { id: cmb.id },
      update: {},
      create: cmb,
    });
  }

  // 4. Seed Default Branch-Wise SEO Phone Numbers (idempotent upsert)
  const seoNumbers = [
    {
      id: 'SEO-SOUTH-01',
      label: 'South Delhi SEO Line (HQ)',
      seoSource: 'Google Business Profile — South',
      publishedPhone: '+91 98765 00001',
      virtualDid: null,
      locationId: 'LOC-1',
      siteMapUrl: 'https://maps.google.com/?q=28.5245,77.1855',
      managerEscalationPhone: '+91 98765 00001',
      ambulanceDispatchPhone: '+91 98765 00011',
      voiceMode: 'OWNER_GREETING_WHATSAPP' as const,
      active: true,
    },
    {
      id: 'SEO-NORTH-01',
      label: 'North Park SEO Line',
      seoSource: 'Google Business Profile — North',
      publishedPhone: '+91 98765 00002',
      virtualDid: null,
      locationId: 'LOC-2',
      siteMapUrl: 'https://maps.google.com/?q=28.7041,77.1025',
      managerEscalationPhone: '+91 98765 00002',
      ambulanceDispatchPhone: '+91 98765 00022',
      voiceMode: 'OWNER_GREETING_WHATSAPP' as const,
      active: true,
    },
    {
      id: 'SEO-EAST-01',
      label: 'East Crematorium SEO Line',
      seoSource: 'Website & Google Search — East',
      publishedPhone: '+91 98765 00003',
      virtualDid: null,
      locationId: 'LOC-3',
      siteMapUrl: 'https://maps.google.com/?q=28.6279,77.2786',
      managerEscalationPhone: '+91 98765 00003',
      ambulanceDispatchPhone: '+91 98765 00033',
      voiceMode: 'AI_VOICE_HYBRID' as const,
      active: true,
    },
  ];

  for (const seo of seoNumbers) {
    await prisma.seoNumber.upsert({
      where: { id: seo.id },
      update: {},
      create: seo,
    });
  }

  // 5. Seed Bootstrap Super Admin User (from BOOTSTRAP_ADMIN_EMAIL env var)
  const adminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'krydacloud@gmail.com')
    .trim()
    .toLowerCase();
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      assignedLocationId: null,
    },
    create: {
      uid: 'USR-SUPERADMIN-01',
      email: adminEmail,
      displayName: 'Super Administrator',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
    },
  });

  console.log(`Seed complete. Bootstrap Super Admin email: ${adminEmail}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
