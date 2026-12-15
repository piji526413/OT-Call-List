// Pure in-memory synthetic staging replica. No network calls.
import {PGlite} from "@electric-sql/pglite";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
const db=new PGlite({extensions:{pgcrypto}});
const one=async sql=>Object.values((await db.query(sql)).rows[0])[0];
const rpc=(name,args)=>one("select ot_private."+name+"(repeat('a',64),"+args+")");
try {
 await db.exec("create schema extensions; create role anon;create role authenticated;create role service_role;");
 for(const f of ["tests/hosted/baseline","supabase/migrations/20261213000100_regular_ot","supabase/migrations/20261213000200_current_lists","tests/hosted/admin","tests/hosted/original-admin","supabase/migrations/20261214000100_staging_corrections","supabase/migrations/20261215000100_completion_snapshots"])
   await db.exec(await readFile(f+".sql","utf8"));
 await db.exec(`select ot_private.set_admin_password('123456');
 insert into ot_private.admin_sessions(token_hash,expires_at) values(repeat('a',64),now()+interval '1 hour');
 `);
 await assert.rejects(rpc("add_employee","'Duplicate',1,'CI',false"));
 await rpc("edit_employee","1,'Synthetic New',3,true");
 await rpc("adjust_ot_hours","1,8");
 await rpc("adjust_ot_hours","3,16");
 await assert.rejects(rpc("adjust_ot_hours","1,-9"));
 const datedCall=async (scope,offset)=>{
   const session=await rpc("start_ot_session","'"+scope+"'");
   await db.exec("update ot_sessions set session_date=session_date-"+offset+" where id="+session);
   return session;
 };
 const id=await datedCall("CI",6);
 const reset=()=>rpc("new_job_pick","'CI','123456','test'");
 await assert.rejects(reset(),/in progress/);
 await rpc("submit_ot_action",id+",1,'P',true");
 await rpc("complete_ot_session",id);
 assert.equal(await one("select painter_ot_hours from ot_history where employee_id=3"),16);
 assert.equal(await one("select count(*)::int from ot_calls"),1);
 assert.equal((await reset()).success,true);
 assert.equal(await one("select ci_ot_hours from employees where id=1"),0);
 assert.equal(await one("select ci_ot_hours from ot_history where employee_id=1"),16);
 assert.equal(await one("select painter_ot_hours from employees where id=3"),16);
 assert.equal(await one("select department from ot_private.ot_hour_adjustments"),"Painter");
 await rpc("adjust_ot_hours","3,4");
 const painter=await datedCall("Painter",4);
 await rpc("submit_ot_action",painter+",4,'S',false");
 await rpc("complete_ot_session",painter);
 await rpc("adjust_ot_hours","1,7");
 const ci=await datedCall("CI",2);
 await rpc("submit_ot_action",ci+",2,'C',false");
 await rpc("complete_ot_session",ci);
 const snapshots=async (id,col)=>(await db.query("select "+col+" as hours from ot_history where employee_id="+id+" order by snapshot_date")).rows.map(r=>Number(r.hours));
 assert.deepEqual(await snapshots(1,"ci_ot_hours"),[16,0,7]);
 assert.deepEqual(await snapshots(2,"ci_ot_hours"),[0,0,8]);
 assert.deepEqual(await snapshots(3,"painter_ot_hours"),[16,20,20]);
 assert.deepEqual(await snapshots(4,"painter_ot_hours"),[0,8,8]);
 assert.deepEqual(await snapshots(5,"ci_ot_hours"),[]);
 assert.equal(await one("select count(*)::int from ot_calls"),3);
 console.log("PASS CI-only and Painter-only calls, P/S/C, adjustment, reset, unselected balances, immutable history and CTA exclusion");
 let list;
 for(const operation of ["start","save","commit","edit","start"]){
   const data={operation,revision:list?.revision,slot:list?2:1,date:"2026-07-03",choices:{1:"P",3:"S"}};
   list=await rpc("holiday_request","'"+JSON.stringify(data)+"'");
   assert.equal(list.committed,operation!=="start");
   assert.equal(list.pending,["save","edit"].includes(operation));
   await db.exec("set role anon");
   assert.equal(await one("select count(*)::int from holiday_ot"),operation==="start"?0:1);
   await assert.rejects(db.exec("delete from holiday_ot"));
   await db.exec("reset role");
 }
 assert.deepEqual(list.choices,{});
 assert.equal(await one("select count(*)::int from holiday_ot"),1);
 for(const message of ["First shift","Updated\nSecond shift"]){
   const payload=JSON.stringify({operation:"publish",message});
   const row=await rpc("assignment_request","'"+payload+"'");
   assert.equal(row.message,message);
   assert.equal(await one("select (expires_at at time zone 'America/New_York')::time = time '00:00' from ot_assignment"),true);
 }
 await rpc("assignment_request",`'{"operation":"clear"}'`);
 assert.equal(await one("select count(*)::int from ot_assignment"),0);
 await rpc("remove_employee","5");
 await rpc("add_employee","'Synthetic Reuse',1,'CTA',false");
 for(let i=0;i<20;i++) await rpc("adjust_ot_hours","3,1");
 for (const [page,size] of [[1,20],[2,3]]) assert.equal(await one("select count(*)::int from ot_private.get_adjustment_history(repeat('a',64),"+page+")"),size);
 await db.exec("insert into ot_private.admin_login_attempts(client_identifier,successful) select 'blocked',false from generate_series(1,5)");
 assert.equal(await one("select ot_private.is_login_blocked('blocked')"),true);
 assert.equal(await one("select ot_private.verify_admin_password('123456')"),true);
 assert.equal(await one("select ot_private.verify_admin_password('1234')"),false);
 await assert.rejects(rpc("change_admin_pin","'123456','123'"));
 assert.equal((await rpc("change_admin_pin","'123456','6543210'")).success,true);
 assert.equal(await one("select ot_private.is_admin_session_valid(repeat('a',64))"),false);
 console.log("Synthetic staging schema checks passed");
} catch(e){console.error(e.message,e.where);process.exitCode=1} finally{await db.close()}
