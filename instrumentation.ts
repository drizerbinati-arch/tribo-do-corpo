export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"&&process.env.DATABASE_URL){
   const {startNotificationWorker}=await import("./lib/notification-worker");
   startNotificationWorker();
   const {startAsaasWorker}=await import("./lib/asaas-worker");
   startAsaasWorker();
 }
}
