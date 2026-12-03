import { OpenAPIObject, SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';

// Documentation schemas mirror the public DTOs; TypeORM entities never cross this boundary.
export function documentResources(document:OpenAPIObject):OpenAPIObject {
  const string={type:'string' as const}, uuid={...string,format:'uuid'};
  const choice=(...values:string[]):SchemaObject=>({...string,enum:values});
  const fields:Record<string,Record<string,SchemaObject>>={
    users:{name:string,email:{...string,format:'email'},password:{...string,format:'password',minLength:12,maxLength:72,writeOnly:true},role:choice('ADMIN','DEVOPS','VIEWER'),teamId:{...uuid,nullable:true}},
    teams:{name:string,description:string},
    projects:{name:string,description:string,teamId:uuid},
    environments:{name:choice('DEVELOPMENT','STAGING','PRODUCTION'),projectId:uuid},
    servers:{name:string,provider:string,region:string,cpuCores:{type:'integer',minimum:1},ramGb:{type:'number',exclusiveMinimum:true,minimum:0},storageGb:{type:'number',exclusiveMinimum:true,minimum:0},ipAddress:string,status:choice('RUNNING','STOPPED','MAINTENANCE'),projectId:uuid},
    applications:{name:string,version:string,status:choice('RUNNING','STOPPED','DEPLOYING'),serverId:uuid,environmentId:uuid},
    'alert-rules':{name:string,serverId:uuid,metric:choice('CPU','RAM'),threshold:{type:'number',minimum:0,maximum:100},severity:choice('INFO','WARNING','CRITICAL'),enabled:{type:'boolean'}},
  };
  document.components??={};document.components.schemas??={};
  for(const [name,properties] of Object.entries(fields)) {
    const required=Object.keys(properties).filter(k=>k!=='description'&&(k!=='teamId'||name==='projects'));
    const safe={...properties};delete safe.password;
    document.components.schemas[name]={type:'object',properties:{id:uuid,...safe}};
    document.components.schemas[`${name}-create`]={type:'object',additionalProperties:false,properties,required};
    document.components.schemas[`${name}-patch`]={type:'object',additionalProperties:false,minProperties:1,properties};
    const ref={$ref:`#/components/schemas/${name}`};
    const security=[{cookie:[]}];
    const responses={401:{description:'Sign in required'},403:{description:'Role or Origin denied'},409:{description:'Relationship or history conflict'}};
    const id={name:'id',in:'path' as const,required:true,schema:uuid};
    const origin={name:'Origin',in:'header' as const,required:true,schema:string,description:'Exactly APP_ORIGIN'};
    const write=(method:'post'|'patch')=>({tags:[name],summary:`${method==='post'?'Create':'Update'} ${name}`,security,parameters:method==='post'?[origin]:[id,origin],requestBody:{required:true,content:{'application/json':{schema:{$ref:`#/components/schemas/${name}-${method==='post'?'create':'patch'}`}}}},responses:{...responses,[method==='post'?'201':'200']:{description:'Saved resource',content:{'application/json':{schema:ref}}}}});
    document.paths[`/api/${name}`]={
      get:{tags:[name],summary:`List ${name}`,security,parameters:[{name:'page',in:'query',schema:{type:'integer',minimum:1}},{name:'limit',in:'query',schema:{type:'integer',minimum:1,maximum:100}},{name:'q',in:'query',schema:string}],responses:{...responses,200:{description:'Paginated resources; additional filters are specified in docs/api-contract.md',content:{'application/json':{schema:{type:'object',properties:{items:{type:'array',items:ref},total:{type:'integer'},page:{type:'integer'},limit:{type:'integer'}}}}}}}},
      post:write('post'),
    };
    document.paths[`/api/${name}/{id}`]={
      get:{tags:[name],summary:`Read ${name}`,security,parameters:[id],responses:{...responses,200:{description:'Resource',content:{'application/json':{schema:ref}}}}},
      patch:write('patch'),
      delete:{tags:[name],summary:`Delete unreferenced ${name}`,security,parameters:[id,origin],responses:{...responses,204:{description:'Deleted; referenced history prevents deletion'}}},
    };
  }
  // Replace generic collection placeholders with usable resource-specific operations.
  delete document.paths['/api/{collection}'];delete document.paths['/api/{collection}/{id}'];
  return document;
}
