import bcrypt from 'bcryptjs';
import { makeDataSource } from '../data-source';
import { User } from '../entities';
import { input, UserDto } from '../../modules/dto';

async function createAdmin() {
  const dto=input(UserDto,{name:process.env.ADMIN_NAME||'Administrator',email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD,role:'ADMIN'});
  dto.email=dto.email.toLowerCase();
  const db=await makeDataSource().initialize();
  try {
    if(await db.getRepository(User).existsBy({email:dto.email})) throw new Error('An account already exists with that email; no changes made');
    await db.getRepository(User).save({name:dto.name,email:dto.email,role:'ADMIN',teamId:null,passwordHash:await bcrypt.hash(dto.password,12)});
    console.log(`Administrator created: ${dto.email}`);
  } finally {await db.destroy();}
}
void createAdmin().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exit(1);});
