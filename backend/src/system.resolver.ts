import { Field, ObjectType, Query, Resolver } from '@nestjs/graphql';
import { Public } from './auth/public.decorator';

@ObjectType('PlatformStatus')
class PlatformStatus {
  @Field()
  service!: string;

  @Field()
  status!: string;
}

@Resolver(() => PlatformStatus)
@Public()
export class SystemResolver {
  @Query(() => PlatformStatus, { name: 'platformStatus' })
  platformStatus(): PlatformStatus {
    return { service: 'vaxi-api-gateway', status: 'ok' };
  }
}
