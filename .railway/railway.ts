import { defineRailway, github, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const state = volume("keeper-state");
  const keeper = service("tarrrif-keeper", {
    source: github("gowthamchoudhary/TARIFF", {branch:"main"}),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "phase2/Dockerfile",
      watchPatterns: ["/phase2/**","/phase4/app/idl.json","/.railway/**"],
    },
    deploy: {
      numReplicas: 1,
      sleepApplication: false,
      healthcheckPath: "/healthz",
      healthcheckTimeout: 120,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 10,
    },
    volumeMounts:{"/app/phase2/target":state},
    env:{
      PORT:"8787",ORIGINS:"https://tarrrif-devnet.vercel.app",
      ROOM_CAP:"3",DAILY_ROOMS:"24",WAITING_MINUTES:"15",
      TRADE:"60",RESULTS:"15"
    }
  });
  return project("tarrrif-blitz",{resources:[state,keeper]});
});
