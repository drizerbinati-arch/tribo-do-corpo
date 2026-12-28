import type {NextConfig} from "next";
const config:NextConfig={output:"standalone",serverExternalPackages:["pg","web-push"],poweredByHeader:false};
export default config;
