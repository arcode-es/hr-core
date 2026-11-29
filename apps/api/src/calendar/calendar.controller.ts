import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Res } from '@nestjs/common';
import type { CalendarFeedDto } from '@hr/shared';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AllowWithoutMfa, AuthUser, CurrentUser, Public } from '../common/context';
import { strictLimit } from '../common/throttle';
import { CalendarService } from './calendar.service';

/** Calendario iCal de turnos y ausencias: la URL privada de cada persona y el archivo que leen los calendarios. */
@AllowWithoutMfa()
@Controller()
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('me/calendar')
  status(@CurrentUser() user: AuthUser): Promise<CalendarFeedDto> {
    return this.calendar.status(user.id);
  }

  /** Activa el calendario o da una URL nueva (la anterior deja de valer). */
  @Post('me/calendar')
  @HttpCode(200)
  enable(@CurrentUser() user: AuthUser): Promise<CalendarFeedDto> {
    return this.calendar.enable(user.id);
  }

  @Delete('me/calendar')
  @HttpCode(204)
  disable(@CurrentUser() user: AuthUser): Promise<void> {
    return this.calendar.disable(user.id);
  }

  /** Lo que piden Google Calendar, Outlook o el móvil cada cierto tiempo. Sin sesión: la URL va firmada. */
  @Public()
  @Get('calendar/:userId/:file')
  @Throttle({ default: { limit: strictLimit(60), ttl: 60_000 } })
  async feed(@Param('userId') userId: string, @Param('file') file: string, @Res() res: Response): Promise<void> {
    const ics = await this.calendar.feed(userId, file);
    if (ics === null) throw new NotFoundException({ code: 'NOT_FOUND' });
    res
      .set({
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="hr-core.ics"',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(ics);
  }
}
