import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { VaxiPrincipal } from '../auth/identity.service';
import { CreateKnowledgeBaseDto } from './create-knowledge-base.dto';
import { UploadKnowledgeSourceDto } from './upload-knowledge-source.dto';
import { KnowledgeBasesService } from './knowledge-bases.service';
import { KnowledgeIngestionService } from './knowledge-ingestion.service';
import { SearchKnowledgeDto } from './search-knowledge.dto';

type AuthenticatedRequest = { principal?: VaxiPrincipal };

@Controller('knowledge-bases')
export class KnowledgeBasesController {
  constructor(
    private readonly knowledgeBases: KnowledgeBasesService,
    private readonly ingestion: KnowledgeIngestionService,
  ) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.knowledgeBases.list(request.principal);
  }

  @Get(':knowledgeBaseId')
  get(@Req() request: AuthenticatedRequest, @Param('knowledgeBaseId', new ParseUUIDPipe()) id: string) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.knowledgeBases.get(request.principal, id);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateKnowledgeBaseDto) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.knowledgeBases.create(request.principal, input);
  }

  @Post(':knowledgeBaseId/sources')
  uploadSource(
    @Req() request: AuthenticatedRequest,
    @Param('knowledgeBaseId', new ParseUUIDPipe()) id: string,
    @Body() input: UploadKnowledgeSourceDto,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.knowledgeBases.uploadSource(request.principal, id, input);
  }

  @Post(':knowledgeBaseId/sources/:sourceId/index')
  indexSource(
    @Req() request: AuthenticatedRequest,
    @Param('knowledgeBaseId', new ParseUUIDPipe()) knowledgeBaseId: string,
    @Param('sourceId', new ParseUUIDPipe()) sourceId: string,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.ingestion.indexSource(request.principal, knowledgeBaseId, sourceId);
  }

  @Post(':knowledgeBaseId/search')
  search(
    @Req() request: AuthenticatedRequest,
    @Param('knowledgeBaseId', new ParseUUIDPipe()) knowledgeBaseId: string,
    @Body() input: SearchKnowledgeDto,
  ) {
    if (!request.principal) throw new UnauthorizedException('A VAXI access token is required.');
    return this.ingestion.search(request.principal, knowledgeBaseId, input.query, input.limit ?? 8);
  }
}
