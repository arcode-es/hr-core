import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  type CreateSwapInput,
  createSwapSchema,
  type ReviewSwapInput,
  reviewSwapSchema,
  type ShiftSwapDto,
  type ShiftSwapList,
  type SwapCandidate,
  type UnavailabilityDto,
  type UnavailabilityInput,
  unavailabilityQuerySchema,
  unavailabilitySchema,
} from '@hr/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, CurrentWorkspace, WorkspaceContext, ApiKeyAllowed } from '../common/context';
import { ZodPipe } from '../common/zod.pipe';
import { AvailabilityService } from './availability.service';
import { SwapsService } from './swaps.service';

/** Cambio de turnos entre compañeros, con aceptación del compañero y aprobación de quien supervisa. */
@ApiKeyAllowed()
@Controller('shift-swaps')
export class SwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext): Promise<ShiftSwapList> {
    return this.swaps.list(user.id, ws);
  }

  @Get('candidates')
  candidates(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Query(new ZodPipe(z.object({ shiftId: z.string().uuid() }))) q: { shiftId: string }): Promise<SwapCandidate[]> {
    return this.swaps.candidates(user.id, ws, q.shiftId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Body(new ZodPipe(createSwapSchema)) dto: CreateSwapInput): Promise<ShiftSwapDto> {
    return this.swaps.create(user.id, ws, dto);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<ShiftSwapDto> {
    return this.swaps.accept(user.id, ws, id);
  }

  @Post(':id/decline')
  @HttpCode(200)
  decline(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<ShiftSwapDto> {
    return this.swaps.decline(user.id, ws, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<ShiftSwapDto> {
    return this.swaps.cancel(user.id, ws, id);
  }

  @Post(':id/review')
  @HttpCode(200)
  review(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reviewSwapSchema)) dto: ReviewSwapInput): Promise<ShiftSwapDto> {
    return this.swaps.review(user.id, ws, id, dto);
  }
}

/** Cuándo no está disponible cada persona. */
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Query(new ZodPipe(unavailabilityQuerySchema)) q: { from: string; to: string }): Promise<UnavailabilityDto[]> {
    return this.availability.list(user.id, ws, q.from, q.to);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Body(new ZodPipe(unavailabilitySchema)) dto: UnavailabilityInput): Promise<UnavailabilityDto> {
    return this.availability.create(user.id, ws, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @CurrentWorkspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.availability.remove(user.id, ws, id);
  }
}
