import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateAgentDto } from './create-agent.dto';
import { AgentsService } from './agents.service';
import { RunAgentDto } from './run-agent.dto';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('agents')
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.list(request.principal);
  }

  @Get(':agentId')
  get(@Req() request: AuthenticatedRequest, @Param('agentId', new ParseUUIDPipe()) agentId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.get(request.principal, agentId);
  }

  @Delete(':agentId')
  remove(@Req() request: AuthenticatedRequest, @Param('agentId', new ParseUUIDPipe()) agentId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.remove(request.principal, agentId);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateAgentDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.create(request.principal, input);
  }

  @Post(':agentId/activate')
  activate(@Req() request: AuthenticatedRequest, @Param('agentId', new ParseUUIDPipe()) agentId: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.activate(request.principal, agentId);
  }

  @Post(':agentId/run')
  run(@Req() request: AuthenticatedRequest, @Param('agentId', new ParseUUIDPipe()) agentId: string, @Body() input: RunAgentDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.agents.run(request.principal, agentId, input);
  }
}
