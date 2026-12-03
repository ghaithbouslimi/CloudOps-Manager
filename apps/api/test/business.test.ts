import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { exceeded, availability } from '../src/modules/monitoring';
import { input, ProfileDto, ServerDto, RuleDto, integer } from '../src/modules/dto';
import { requireRole, checkOrigin } from '../src/modules/auth';
import { User } from '../src/database/entities';
import { Request } from 'express';

test('threshold comparison is strict and availability handles no data',()=>{
  assert.equal(exceeded(90,90),false);assert.equal(exceeded(91,90),true);
  assert.equal(availability([]),null);assert.equal(availability([{available:true},{available:false}]),50);
});
test('viewer cannot mutate operational resources; admin and devops can',()=>{
  assert.throws(()=>requireRole({role:'VIEWER'} as User,['ADMIN','DEVOPS']));
  assert.doesNotThrow(()=>requireRole({role:'DEVOPS'} as User,['ADMIN','DEVOPS']));
  assert.throws(()=>requireRole({role:'DEVOPS'} as User,['ADMIN']));
});
test('profile rejects privilege escalation and invalid passwords',()=>{
  assert.throws(()=>input(ProfileDto,{role:'ADMIN'},true));
  assert.throws(()=>input(ProfileDto,{password:'short'},true));
  assert.throws(()=>input(ProfileDto,{},true));
  assert.equal(input(ProfileDto,{name:'Ada'},true).name,'Ada');
});
test('resource validation rejects invalid percentages, IP and unknown fields',()=>{
  assert.throws(()=>input(RuleDto,{threshold:101},true));
  assert.throws(()=>input(ServerDto,{ipAddress:'nope'},true));
  assert.throws(()=>input(ServerDto,{cpuCores:1.5},true));
  assert.throws(()=>input(ServerDto,{id:'client-assigned'},true));
  assert.throws(()=>integer('1001',240,1,1000));
});
test('mutating requests require exact configured Origin, including login',()=>{
  const saved=process.env.APP_ORIGIN;process.env.APP_ORIGIN='http://localhost:8088';
  try {
    assert.throws(()=>checkOrigin({method:'POST',get:()=>undefined} as unknown as Request));
    assert.throws(()=>checkOrigin({method:'POST',get:(name:string)=>name==='origin'?'http://evil.example':undefined} as unknown as Request));
    assert.doesNotThrow(()=>checkOrigin({method:'POST',get:(name:string)=>name==='origin'?'http://localhost:8088':'same-origin'} as unknown as Request));
  } finally {if(saved===undefined) delete process.env.APP_ORIGIN;else process.env.APP_ORIGIN=saved;}
});
