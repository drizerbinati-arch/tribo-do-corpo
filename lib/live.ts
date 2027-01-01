import type {Setting} from "./gym";
export type Fit={positions?:Setting[];seat:string;backrest:string;height:string};
export type Kind="help"|"share"|"watch";
export type Ticket={
 id:string;machine:string;name:string;area:string;icon?:string;kind:Kind;created:string;
 state:"pending"|"taken"|"accepted"|"declined"|"done"|"free"|"ended"|"blocked";
 student?:string;mine?:boolean;incoming?:boolean;
};
export type LineInfo={machine:string;name:string;total:number;minutes?:number;
 mine?:{ticket:string;position:number;called:boolean;seconds:number}};
export type LiveData={lines?:LineInfo[];requests:Ticket[];fits:(Fit&{machine:string})[]};
export type Action={action:"join";machine:string}|{action:"leave";ticket:string}|{action:"fit";machine:string;settings:Fit}|{action:Kind;machine:string}|{action:"take"|"done"|"accept"|"decline"|"dismiss";id:string};
export const blank:LiveData={requests:[],fits:[]};
