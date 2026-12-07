const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // ─── Admin user ───────────────────────────────────────────────────────────
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@fitflow.com' },
    update: {},
    create: {
      name: 'Admin',
      email: 'admin@fitflow.com',
      password: adminPassword,
      role: 'ADMIN',
    },
  });
  console.log('Admin user created:', admin.email);

  // ─── Exercise list ────────────────────────────────────────────────────────
  // Technique videos all come from the ScottHermanFitness YouTube channel, for consistency.
  const exercises = [
    { name: 'Bench Press', muscleGroup: 'Chest', videoUrl: 'https://www.youtube.com/watch?v=rT7DgCr-3pg' },
    { name: 'Incline Bench Press', muscleGroup: 'Chest', videoUrl: 'https://www.youtube.com/watch?v=SrqOu55lrYU' },
    { name: 'Push-Up', muscleGroup: 'Chest', videoUrl: 'https://www.youtube.com/watch?v=wxhNoKZlfY8' },
    { name: 'Cable Fly', muscleGroup: 'Chest', videoUrl: 'https://www.youtube.com/watch?v=8Um35Es-ROE' },
    { name: 'Pull-Up', muscleGroup: 'Back', videoUrl: 'https://www.youtube.com/watch?v=ylVmNQlKdAI' },
    { name: 'Barbell Row', muscleGroup: 'Back', videoUrl: 'https://www.youtube.com/watch?v=9efgcAjQe7E' },
    { name: 'Lat Pulldown', muscleGroup: 'Back', videoUrl: 'https://www.youtube.com/watch?v=CAwf7n6Luuc' },
    { name: 'Seated Cable Row', muscleGroup: 'Back', videoUrl: 'https://www.youtube.com/watch?v=7o2oolbmzeI' },
    { name: 'Overhead Press', muscleGroup: 'Shoulders', videoUrl: 'https://www.youtube.com/watch?v=2yjwXTZQDDI' },
    { name: 'Lateral Raise', muscleGroup: 'Shoulders', videoUrl: 'https://www.youtube.com/watch?v=3VcKaXpzqRo' },
    { name: 'Front Raise', muscleGroup: 'Shoulders', videoUrl: 'https://www.youtube.com/watch?v=-t7fuZ0KhDA' },
    { name: 'Barbell Curl', muscleGroup: 'Biceps', videoUrl: 'https://www.youtube.com/watch?v=QZEqB6wUPxQ' },
    { name: 'Dumbbell Curl', muscleGroup: 'Biceps', videoUrl: 'https://www.youtube.com/watch?v=sAq_ocpRh_I' },
    { name: 'Hammer Curl', muscleGroup: 'Biceps', videoUrl: 'https://www.youtube.com/watch?v=zC3nLlEvin4' },
    { name: 'Tricep Pushdown', muscleGroup: 'Triceps', videoUrl: 'https://www.youtube.com/watch?v=_w-HpW70nSQ' },
    { name: 'Skull Crusher', muscleGroup: 'Triceps', videoUrl: 'https://www.youtube.com/watch?v=RavQHfFxbdA' },
    { name: 'Dips', muscleGroup: 'Triceps', videoUrl: 'https://www.youtube.com/watch?v=8UugSoVJLag' },
    { name: 'Squat', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=1oed-UmAxFs' },
    { name: 'Leg Press', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=oujca3_Shgw' },
    { name: 'Lunges', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=D7KaRcUTQeE' },
    { name: 'Leg Curl', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=1Tq3QdYUuHs' },
    { name: 'Leg Extension', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=YyvSfVjQeL0' },
    { name: 'Calf Raise', muscleGroup: 'Legs', videoUrl: 'https://www.youtube.com/watch?v=3UWi44yN-wM' },
    { name: 'Deadlift', muscleGroup: 'Full Body', videoUrl: 'https://www.youtube.com/watch?v=n454SpMZRt8' },
    { name: 'Romanian Deadlift', muscleGroup: 'Full Body', videoUrl: 'https://www.youtube.com/watch?v=JCXUYuzwNrM' },
    { name: 'Plank', muscleGroup: 'Core', videoUrl: 'https://www.youtube.com/watch?v=fqzUlmyTpJk' },
    { name: 'Crunch', muscleGroup: 'Core', videoUrl: 'https://www.youtube.com/watch?v=NGRKFMKhF8s' },
    { name: 'Russian Twist', muscleGroup: 'Core', videoUrl: 'https://www.youtube.com/watch?v=pDTHSnoGoEc' },
  ];

  for (const exercise of exercises) {
    await prisma.exercise.upsert({
      where: { name: exercise.name },
      update: { videoUrl: exercise.videoUrl },
      create: exercise,
    });
  }
  console.log(`${exercises.length} exercises seeded.`);

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
