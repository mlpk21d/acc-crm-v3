import 'server-only';
import {z} from 'zod';
import {getDbPool} from '@/lib/db';
import {requirePermission} from '@/features/auth/session';
import {getProjectFinancials,summarizeProjectFinancials} from '@/features/projects/financial-data';
import type {Proposal,ProposalMedia,ProposalProject,ProposalRoom} from './model';
const contactSql=`COALESCE(NULLIF(trim(concat_ws(' ',c.first_name,c.last_name)),''),c.company_name,NULLIF(p.project_contact_name,''),'')`;
export async function searchProposalProjects(query:string) {
 await requirePermission('proposals:read');
 const q=query.trim().slice(0,100).replace(/[\\%_]/g,'\\$&');
 return (await getDbPool().query<Pick<ProposalProject,'id'|'name'|'contact'>>(`SELECT p.id,p.name,${contactSql} AS contact FROM public.projects p LEFT JOIN public.contacts c ON c.id=p.contact_id WHERE p.deleted_at IS NULL AND ($1='' OR p.name ILIKE '%'||$1||'%') ORDER BY p.name,p.id LIMIT 25`,[q])).rows;
}
export async function getProposalProject(id:string):Promise<ProposalProject|null> {
 await requirePermission('proposals:read');
 if(!z.uuid().safeParse(id).success)return null;
 const project=(await getDbPool().query<Pick<ProposalProject,'id'|'name'|'contact'>>(`SELECT p.id,p.name,${contactSql} AS contact FROM public.projects p LEFT JOIN public.contacts c ON c.id=p.contact_id WHERE p.id=$1 AND p.deleted_at IS NULL`,[id])).rows[0];
 if(!project)return null;
 const financials=await getProjectFinancials(id, "proposals:read");
 const rooms=(await getDbPool().query<ProposalRoom>('SELECT id,room_name FROM public.project_rooms WHERE project_id=$1 AND enabled=true ORDER BY sort_order,id',[id])).rows;
 return {...project,rooms,price:summarizeProjectFinancials(financials.project,financials.rooms).totalCost.toFixed(2)};
}
export async function listProposals(query:string,page:number) {
 await requirePermission('proposals:read');
 const q=query.trim().slice(0,100).replace(/[\\%_]/g,'\\$&');
 return (await getDbPool().query<{id:string;name:string;contact:string;created_at:Date}>(`SELECT pr.id,p.name,${contactSql} AS contact,pr.created_at FROM public.proposals pr JOIN public.projects p ON p.id=pr.project_id LEFT JOIN public.contacts c ON c.id=p.contact_id WHERE p.deleted_at IS NULL AND ($1='' OR p.name ILIKE '%'||$1||'%') ORDER BY pr.created_at DESC,pr.id DESC LIMIT 26 OFFSET $2`,[q,(page-1)*25])).rows;
}
export async function getProposal(id:string) {
 await requirePermission('proposals:read');
 if(!z.uuid().safeParse(id).success)return null;
 const proposal=(await getDbPool().query<Proposal>('SELECT pr.*,pr.show_deposit_percentage AS show_deposit FROM public.proposals pr JOIN public.projects p ON p.id=pr.project_id WHERE pr.id=$1 AND p.deleted_at IS NULL',[id])).rows[0];
 if(!proposal)return null;
 const project=await getProposalProject(proposal.project_id);
 if(!project)return null;
 const media=(await getDbPool().query<ProposalMedia>('SELECT id,title,filename,room_id,is_main FROM public.proposal_media WHERE proposal_id=$1 ORDER BY sort_order,id',[id])).rows;
 return {proposal,project,media};
}
