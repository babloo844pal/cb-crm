import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { MANAGER_AND_ABOVE_ROLES, requireAuth } from '@/lib/server/auth';
import { isAdminRole, type ServiceType } from '@/lib/types';
import { enforceRateLimit, handleApiError } from '@/lib/server/security';
import {
  generateHistoricalImportTemplate,
  type ImportCatalogCombo,
  type ImportCatalogLocation,
  type ImportCatalogService,
} from '@/lib/server/excelImport';

export async function GET(request: NextRequest) {
  try {
    enforceRateLimit(request, 'import:template', 30, 60_000);
    const user = await requireAuth(request, { roles: MANAGER_AND_ABOVE_ROLES });
    const isManagerLocked = !isAdminRole(user.role);

    const [locationsRaw, servicesRaw, combosRaw] = await Promise.all([
      prisma.location.findMany({
        where: isManagerLocked ? { id: user.assignedLocationId! } : {},
        orderBy: { createdAt: 'asc' },
      }),
      prisma.serviceItem.findMany({
        orderBy: { createdAt: 'asc' },
      }),
      prisma.comboPackage.findMany({
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const locations: ImportCatalogLocation[] = locationsRaw.map((loc) => ({
      id: loc.id,
      name: loc.name,
      code: loc.code,
      address: loc.address,
      phone: loc.phone,
      supportedServices: (Array.isArray(loc.supportedServices)
        ? loc.supportedServices.filter(
            (s): s is ServiceType => s === 'BURIAL' || s === 'CREMATION'
          )
        : ['BURIAL']) as ServiceType[],
    }));

    const services: ImportCatalogService[] = servicesRaw.map((s) => ({
      id: s.id,
      name: s.name,
      price: s.price,
      category: s.category,
      active: s.active,
    }));

    const combos: ImportCatalogCombo[] = combosRaw.map((c) => ({
      id: c.id,
      packageName: c.packageName,
      bundledServiceIds: Array.isArray(c.bundledServiceIds)
        ? c.bundledServiceIds.map(String)
        : [],
      totalOriginalPrice: c.totalOriginalPrice,
      comboPrice: c.comboPrice,
      includesNamePlate: c.includesNamePlate,
      category: c.category,
      active: c.active,
    }));

    const buffer = await generateHistoricalImportTemplate({
      locations,
      services,
      combos,
      isManagerLocked,
    });

    const filename = isManagerLocked && locations[0]
      ? `Peaceful_Paws_Import_${locations[0].code}.xlsx`
      : 'Peaceful_Paws_Historical_Import_Template.xlsx';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
