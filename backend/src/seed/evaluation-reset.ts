import { unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

import {
  DEFAULT_UPLOAD_DIR,
  STORED_FILE_NAME_PATTERN,
} from '../uploads/uploads.constants';
import { EVALUATION_SEED_MARKER } from './evaluation-seed.constants';
import { SeedModule } from './seed.module';

async function resetEvaluationData(): Promise<void> {
  if (!process.argv.includes('--confirm')) {
    throw new Error(
      'No data was changed. Re-run with --confirm to remove evaluation-tagged records.',
    );
  }

  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const connection = app.get<Connection>(getConnectionToken());
    const database = connection.db;
    if (!database) throw new Error('MongoDB connection is not ready');

    const collections = await database.listCollections().toArray();
    const uploadDir = resolve(
      process.env.UPLOAD_DIR || DEFAULT_UPLOAD_DIR,
    );
    const taggedUploads = await database
      .collection('uploads')
      .find(
        { evaluationSeedMarker: EVALUATION_SEED_MARKER },
        { projection: { fileName: 1 } },
      )
      .toArray();
    for (const upload of taggedUploads) {
      if (
        typeof upload.fileName !== 'string' ||
        !STORED_FILE_NAME_PATTERN.test(upload.fileName)
      ) {
        throw new Error('Refusing to delete an evaluation upload with an invalid file name.');
      }
      try {
        await unlink(join(uploadDir, upload.fileName));
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !('code' in error) ||
          error.code !== 'ENOENT'
        ) {
          throw error;
        }
      }
    }

    let removed = 0;
    for (const { name } of collections) {
      if (name.startsWith('system.')) continue;
      const result = await database
        .collection(name)
        .deleteMany({ evaluationSeedMarker: EVALUATION_SEED_MARKER });
      removed += result.deletedCount;
    }

    const sessionFile = resolve(process.cwd(), '.evaluation-session.json');
    try {
      await unlink(sessionFile);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !('code' in error) ||
        error.code !== 'ENOENT'
      ) {
        throw error;
      }
    }

    console.log(`Removed ${removed} evaluation-tagged record(s).`);
  } finally {
    await app.close();
  }
}

resetEvaluationData().catch((error: unknown) => {
  console.error(
    `Evaluation reset failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
