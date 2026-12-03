import net from 'node:net';
const port=Number(process.env.HTTP_PORT||8088);
const server=net.createServer();
server.on('error',e=>{console.error(`Port ${port} unavailable: ${e.code}. Set HTTP_PORT and APP_ORIGIN together in .env.`);process.exitCode=1;});
server.listen(port,'0.0.0.0',()=>{console.log(`Port ${port} available.`);server.close();});
