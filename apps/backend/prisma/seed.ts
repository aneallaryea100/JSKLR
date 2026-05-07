import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";

const prisma = new PrismaClient();
const scryptAsync = promisify(scrypt);

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(32).toString("hex");
  const key = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

function daysFromNow(n: number, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  console.log("Seeding database…");

  // ─── SUPER_ADMIN ─────────────────────────────────────────────────────────────
  const superAdmin = await prisma.user.upsert({
    where: { email: "admin@jsklr.com" },
    update: {},
    create: {
      name: "Platform Admin",
      email: "admin@jsklr.com",
      passwordHash: await hashPassword("SuperAdmin123!"),
      role: "SUPER_ADMIN",
      tenantId: null,
    },
  });
  console.log("  ✓ SUPER_ADMIN:", superAdmin.email);

  // ─── Demo Tenant ─────────────────────────────────────────────────────────────
  const tenant = await prisma.tenant.upsert({
    where: { slug: "demo-salon" },
    update: {},
    create: {
      name: "Demo Salon",
      slug: "demo-salon",
      plan: "PRO",
      primaryColor: "#7c3aed",
      secondaryColor: "#a78bfa",
      settings: {
        create: {
          currency: "USD",
          timezone: "America/New_York",
          bufferTime: 10,
          depositPercentage: 20,
          requireDeposit: false,
          cancellationPolicy: "Free cancellation up to 24 hours before your appointment.",
          emailNotifications: true,
        },
      },
    },
    include: { settings: true },
  });
  console.log("  ✓ Tenant:", tenant.name, "(slug:", tenant.slug + ")");

  // ─── Tenant Admin User ────────────────────────────────────────────────────────
  const owner = await prisma.user.upsert({
    where: { email: "owner@demo-salon.com" },
    update: {},
    create: {
      name: "Sam Owner",
      email: "owner@demo-salon.com",
      passwordHash: await hashPassword("DemoOwner123!"),
      role: "ADMIN",
      tenantId: tenant.id,
    },
  });
  console.log("  ✓ Tenant admin:", owner.email);

  // ─── Services ────────────────────────────────────────────────────────────────
  const [haircut, colorTreatment, beardTrim] = await Promise.all([
    prisma.service.upsert({
      where: { id: "seed-service-haircut" },
      update: {},
      create: {
        id: "seed-service-haircut",
        tenantId: tenant.id,
        name: "Haircut",
        description: "Precision cut tailored to your style. Includes wash and blow-dry.",
        duration: 45,
        price: 45,
        isActive: true,
      },
    }),
    prisma.service.upsert({
      where: { id: "seed-service-color" },
      update: {},
      create: {
        id: "seed-service-color",
        tenantId: tenant.id,
        name: "Color Treatment",
        description: "Full color or highlights. Consultation included.",
        duration: 120,
        price: 110,
        isActive: true,
      },
    }),
    prisma.service.upsert({
      where: { id: "seed-service-beard" },
      update: {},
      create: {
        id: "seed-service-beard",
        tenantId: tenant.id,
        name: "Beard Trim",
        description: "Shape and style your beard.",
        duration: 20,
        price: 22,
        isActive: true,
      },
    }),
  ]);
  console.log("  ✓ Services: Haircut, Color Treatment, Beard Trim");

  // ─── Staff ────────────────────────────────────────────────────────────────────
  const alexUser = await prisma.user.upsert({
    where: { email: "alex@demo-salon.com" },
    update: {},
    create: {
      name: "Alex Johnson",
      email: "alex@demo-salon.com",
      passwordHash: await hashPassword("Staff1234!"),
      role: "STAFF",
      tenantId: tenant.id,
    },
  });

  const mariaUser = await prisma.user.upsert({
    where: { email: "maria@demo-salon.com" },
    update: {},
    create: {
      name: "Maria Garcia",
      email: "maria@demo-salon.com",
      passwordHash: await hashPassword("Staff1234!"),
      role: "STAFF",
      tenantId: tenant.id,
    },
  });

  const alexStaff = await prisma.staff.upsert({
    where: { id: "seed-staff-alex" },
    update: {},
    create: {
      id: "seed-staff-alex",
      tenantId: tenant.id,
      userId: alexUser.id,
      bio: "10 years of experience in precision cuts and color.",
      staffServices: {
        create: [
          { serviceId: haircut.id },
          { serviceId: beardTrim.id },
        ],
      },
    },
  });

  const mariaStaff = await prisma.staff.upsert({
    where: { id: "seed-staff-maria" },
    update: {},
    create: {
      id: "seed-staff-maria",
      tenantId: tenant.id,
      userId: mariaUser.id,
      bio: "Specialist in color treatments and balayage.",
      staffServices: {
        create: [
          { serviceId: colorTreatment.id },
          { serviceId: haircut.id },
        ],
      },
    },
  });
  console.log("  ✓ Staff: Alex Johnson, Maria Garcia");

  // ─── Availability ─────────────────────────────────────────────────────────────
  const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"] as const;
  const saturday = "SATURDAY" as const;

  for (const staffId of [alexStaff.id, mariaStaff.id]) {
    // Clear existing to avoid duplication on re-seed
    await prisma.availability.deleteMany({ where: { staffId } });

    await prisma.availability.createMany({
      data: [
        ...weekdays.map((day) => ({
          staffId,
          dayOfWeek: day,
          startTime: "09:00",
          endTime: "17:00",
          isActive: true,
        })),
        {
          staffId,
          dayOfWeek: saturday,
          startTime: "10:00",
          endTime: "14:00",
          isActive: true,
        },
      ],
    });
  }
  console.log("  ✓ Availability set for all staff");

  // ─── Sample Customer ──────────────────────────────────────────────────────────
  const customer = await prisma.user.upsert({
    where: { email: "customer@example.com" },
    update: {},
    create: {
      name: "Jordan Lee",
      email: "customer@example.com",
      passwordHash: await hashPassword("Customer123!"),
      role: "CUSTOMER",
      tenantId: tenant.id,
    },
  });

  // ─── Sample Bookings ──────────────────────────────────────────────────────────
  const bookingsData = [
    {
      id: "seed-booking-1",
      serviceId: haircut.id,
      staffId: alexStaff.id,
      startTime: daysFromNow(1, 10, 0),
      endTime: daysFromNow(1, 10, 45),
      totalAmount: 45,
      status: "CONFIRMED" as const,
      customerName: "Jordan Lee",
      customerEmail: "customer@example.com",
      customerPhone: "+1-555-0101",
    },
    {
      id: "seed-booking-2",
      serviceId: colorTreatment.id,
      staffId: mariaStaff.id,
      startTime: daysFromNow(2, 13, 0),
      endTime: daysFromNow(2, 15, 0),
      totalAmount: 110,
      status: "PENDING" as const,
      customerName: "Casey Rivera",
      customerEmail: "casey@example.com",
      customerPhone: "+1-555-0102",
    },
    {
      id: "seed-booking-3",
      serviceId: beardTrim.id,
      staffId: alexStaff.id,
      startTime: daysFromNow(3, 11, 0),
      endTime: daysFromNow(3, 11, 20),
      totalAmount: 22,
      status: "CONFIRMED" as const,
      customerName: "Taylor Kim",
      customerEmail: "taylor@example.com",
      customerPhone: "+1-555-0103",
    },
    // Past booking (completed)
    {
      id: "seed-booking-4",
      serviceId: haircut.id,
      staffId: mariaStaff.id,
      startTime: daysFromNow(-7, 9, 0),
      endTime: daysFromNow(-7, 9, 45),
      totalAmount: 45,
      status: "COMPLETED" as const,
      customerName: "Jordan Lee",
      customerEmail: "customer@example.com",
      customerPhone: "+1-555-0101",
    },
    // Past booking (cancelled)
    {
      id: "seed-booking-5",
      serviceId: colorTreatment.id,
      staffId: mariaStaff.id,
      startTime: daysFromNow(-3, 14, 0),
      endTime: daysFromNow(-3, 16, 0),
      totalAmount: 110,
      status: "CANCELLED" as const,
      customerName: "Morgan Smith",
      customerEmail: "morgan@example.com",
      customerPhone: "+1-555-0104",
    },
  ];

  for (const booking of bookingsData) {
    await prisma.booking.upsert({
      where: { id: booking.id },
      update: {},
      create: {
        ...booking,
        tenantId: tenant.id,
        customerId: booking.customerEmail === customer.email ? customer.id : null,
        depositAmount: 0,
        notes: null,
      },
    });
  }
  console.log("  ✓ Bookings: 3 upcoming, 1 completed, 1 cancelled");

  // ─── Succeeded payment for completed booking ──────────────────────────────────
  await prisma.payment.upsert({
    where: { id: "seed-payment-1" },
    update: {},
    create: {
      id: "seed-payment-1",
      tenantId: tenant.id,
      bookingId: "seed-booking-4",
      stripePaymentIntentId: "pi_seed_demo_1",
      amount: 45,
      currency: "usd",
      status: "SUCCEEDED",
      isDeposit: false,
    },
  });
  console.log("  ✓ Payment for completed booking");

  console.log("\nSeed complete.\n");
  console.log("Credentials:");
  console.log("  SUPER_ADMIN  admin@jsklr.com          / SuperAdmin123!");
  console.log("  Tenant ADMIN owner@demo-salon.com     / DemoOwner123!");
  console.log("  Staff        alex@demo-salon.com      / Staff1234!");
  console.log("  Staff        maria@demo-salon.com     / Staff1234!");
  console.log("  Customer     customer@example.com     / Customer123!");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
