import {
  closeDb,
  getDb,
  merchantBusinessTypes,
  merchantPlans,
  rideCategories,
} from '@org/database';

export async function runSeed(): Promise<void> {
  const db = getDb();

  await db
    .insert(merchantBusinessTypes)
    .values([
      {
        code: 'brand',
        name: 'Brand',
        description: 'Multi-store retail or food brand',
        requiresFoodSafetyDoc: false,
      },
      {
        code: 'multi_branch',
        name: 'Multi-Branch Business',
        description: 'Business operating multiple local branches',
        requiresFoodSafetyDoc: false,
      },
      {
        code: 'independent_store',
        name: 'Independent Store',
        description: 'Local grocery or retail store',
        requiresFoodSafetyDoc: false,
      },
      {
        code: 'restaurant',
        name: 'Restaurant',
        description: 'Commercial kitchen or dining establishment',
        requiresFoodSafetyDoc: true,
      },
      {
        code: 'home_kitchen',
        name: 'Home-Based Food Business',
        description: 'Independent home chef or cloud home kitchen',
        requiresFoodSafetyDoc: true,
      },
      {
        code: 'individual_seller',
        name: 'Individual Seller',
        description: 'Independent product seller',
        requiresFoodSafetyDoc: false,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(merchantPlans)
    .values([
      {
        tier: 'free',
        name: 'Free',
        description: 'Starter plan for individual sellers and home chefs',
        monthlyPrice: '0.00',
        annualPrice: '0.00',
        maxStores: 1,
        maxStaff: 2,
        maxProducts: 25,
        maxMonthlyOrders: 100,
      },
      {
        tier: 'starter',
        name: 'Starter',
        description: 'For growing local stores and restaurants',
        monthlyPrice: '999.00',
        annualPrice: '9990.00',
        maxStores: 3,
        maxStaff: 10,
        maxProducts: 250,
        maxMonthlyOrders: 1500,
      },
      {
        tier: 'professional',
        name: 'Professional',
        description: 'For multi-branch businesses and regional brands',
        monthlyPrice: '2999.00',
        annualPrice: '29990.00',
        maxStores: 15,
        maxStaff: 50,
        maxProducts: 2500,
        maxMonthlyOrders: 15000,
      },
      {
        tier: 'enterprise',
        name: 'Enterprise',
        description: 'Custom scale for national brands',
        monthlyPrice: '9999.00',
        annualPrice: '99990.00',
        maxStores: 500,
        maxStaff: 1000,
        maxProducts: 50000,
        maxMonthlyOrders: 500000,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(rideCategories)
    .values([
      {
        code: 'bike_taxi',
        name: 'Bike Taxi',
        vehicleType: 'motorcycle',
        baseFare: '15.00',
        perKmRate: '6.00',
        perMinuteRate: '1.00',
        minimumFare: '25.00',
        waitingChargePerMinute: '1.00',
        cancellationFee: '15.00',
        platformCommissionPercent: '15.00',
      },
      {
        code: 'auto',
        name: 'Auto Rickshaw',
        vehicleType: 'scooter',
        baseFare: '25.00',
        perKmRate: '10.00',
        perMinuteRate: '1.50',
        minimumFare: '35.00',
        waitingChargePerMinute: '1.50',
        cancellationFee: '20.00',
        platformCommissionPercent: '15.00',
      },
      {
        code: 'mini_cab',
        name: 'Mini Cab',
        vehicleType: 'car',
        baseFare: '40.00',
        perKmRate: '14.00',
        perMinuteRate: '2.00',
        minimumFare: '60.00',
        waitingChargePerMinute: '2.00',
        cancellationFee: '30.00',
        platformCommissionPercent: '18.00',
      },
    ])
    .onConflictDoNothing();
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await closeDb();
      console.warn('Database seed completed');
    })
    .catch(async (err) => {
      console.error('Database seed failed', err);
      await closeDb();
      process.exit(1);
    });
}
