import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { OccurrencesModule } from './modules/occurrences/occurrences.module.js';
import { CommentsModule } from './modules/comments/comments.module.js';
import { AttachmentsModule } from './modules/attachments/attachments.module.js';
import { EvaluationsModule } from './modules/evaluations/evaluations.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './database/prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    OccurrencesModule,
    CommentsModule,
    AttachmentsModule,
    EvaluationsModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
