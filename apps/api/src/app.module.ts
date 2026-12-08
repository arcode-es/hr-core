import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, DiscoveryModule } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { ApiKeysController } from './api-keys/api-keys.controller';
import { AppThrottlerGuard, isApiKeyRequest } from './common/throttler.guard';
import { OpenApiController } from './openapi/openapi.controller';
import { OpenApiService } from './openapi/openapi.service';
import { AbsencesController } from './absences/absences.controller';
import { AbsencesService } from './absences/absences.service';
import { HolidaysProvider, NagerHolidaysProvider } from './absences/holidays.provider';
import { HolidaysService } from './absences/holidays.service';
import { AccountController } from './account/account.controller';
import { WhistleblowingController } from './whistleblowing/whistleblowing.controller';
import { WhistleblowingService } from './whistleblowing/whistleblowing.service';
import { AvailabilityService } from './swaps/availability.service';
import { AvailabilityController, SwapsController } from './swaps/swaps.controller';
import { SwapsService } from './swaps/swaps.service';
import { CalendarController } from './calendar/calendar.controller';
import { CalendarService } from './calendar/calendar.service';
import { CredentialsController } from './credentials/credentials.controller';
import { CredentialsService } from './credentials/credentials.service';
import { AlertsController } from './alerts/alerts.controller';
import { AlertsService } from './alerts/alerts.service';
import { AuthModule } from './auth/auth.module';
import { type Env, validateEnv } from './config/env';
import { DashboardController } from './dashboard/dashboard.controller';
import { DocumentsController } from './documents/documents.controller';
import { DocumentJobsService } from './documents/document-jobs.service';
import { DocumentsService } from './documents/documents.service';
import { PayrollService } from './documents/payroll.service';
import { ExpensesController } from './expenses/expenses.controller';
import { ExpensesService } from './expenses/expenses.service';
import { GeoController } from './geo/geo.controller';
import { GeoService } from './geo/geo.service';
import { DemoService } from './demo/demo.service';
import { DeploymentModule } from './deployment/deployment.module';
import { InstallService } from './install/install.service';
import { JobsModule } from './jobs/jobs.module';
import { KioskController } from './kiosk/kiosk.controller';
import { KioskService } from './kiosk/kiosk.service';
import { HealthController } from './health/health.controller';
import { MetaController } from './health/meta.controller';
import { LocationsController } from './locations/locations.controller';
import { LocationsService } from './locations/locations.service';
import { OrganizationsController } from './organizations/organizations.controller';
import { DepartmentsService } from './organizations/departments.service';
import { OrganizationsService } from './organizations/organizations.service';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OcrModule } from './ocr/ocr.module';
import { PrismaModule } from './prisma/prisma.module';
import { ScopeModule } from './common/scope.service';
import { PrivacyController } from './privacy/privacy.controller';
import { PrivacyService } from './privacy/privacy.service';
import { ReportsController } from './reports/reports.controller';
import { ManagementReportsService } from './reports/management.service';
import { ReportsService } from './reports/reports.service';
import { ShiftPatternsController } from './shifts/patterns.controller';
import { ShiftPatternsService } from './shifts/patterns.service';
import { ShiftsController } from './shifts/shifts.controller';
import { ShiftsService } from './shifts/shifts.service';
import { StorageModule } from './storage/storage.module';
import { CorrectionsService } from './time/corrections.service';
import { HoursService } from './time/hours.service';
import { TimeController } from './time/time.controller';
import { TimeService } from './time/time.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const perIp = config.get('RATE_LIMIT_PER_MINUTE', { infer: true });
        const perKey = config.get('API_KEY_RATE_LIMIT_PER_MINUTE', { infer: true });
        return [{ ttl: 60_000, limit: (ctx) => (isApiKeyRequest(ctx) ? perKey : perIp) }];
      },
    }),
    DeploymentModule,
    PrismaModule,
    ScopeModule,
    JobsModule,
    StorageModule,
    OcrModule,
    NotificationsModule,
    MailModule,
    AuthModule,
    JwtModule.register({}),
    DiscoveryModule,
  ],
  controllers: [HealthController, MetaController, AccountController, OrganizationsController, LocationsController, GeoController, TimeController, ShiftsController, ExpensesController, DocumentsController, ReportsController, DashboardController, PrivacyController, AbsencesController, KioskController, AlertsController, ShiftPatternsController, CalendarController, CredentialsController, SwapsController, AvailabilityController, WhistleblowingController, ApiKeysController, OpenApiController],
  providers: [OrganizationsService, DepartmentsService, LocationsService, GeoService, TimeService, CorrectionsService, ShiftsService, ShiftPatternsService, HoursService, ExpensesService, DocumentsService, DocumentJobsService, PayrollService, ReportsService, ManagementReportsService, DemoService, InstallService, PrivacyService, AbsencesService, HolidaysService, KioskService, AlertsService, CalendarService, CredentialsService, SwapsService, AvailabilityService, WhistleblowingService, { provide: HolidaysProvider, useClass: NagerHolidaysProvider }, OpenApiService, { provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule {}
