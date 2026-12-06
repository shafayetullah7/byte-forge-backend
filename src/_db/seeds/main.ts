import { seedAdmin } from './admin.seed';
import { seedLanguages } from './language.seed';
import { seedCategories } from './category.seed';
import { seedTags } from './tag.seed';
import { seedDivisionsAndDistricts } from './division-district.seed';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Legacy development seeding is disabled in production');
  }
  console.log('🚀 Starting master seeding process...');

  try {
    await seedLanguages();
    await seedAdmin();
    await seedCategories();
    await seedTags();
    await seedDivisionsAndDistricts();

    console.log('✨ Master seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('💥 Master seeding failed:', error);
    process.exit(1);
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Seeding failed');
  process.exitCode = 1;
});
