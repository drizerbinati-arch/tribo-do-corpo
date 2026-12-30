export type Fit={seat:string;backrest:string;height:string};
export type Kind="help"|"share"|"watch";
export type Ticket={
 id:string;machine:string;name:string;area:string;kind:Kind;created:string;
 state:"pending"|"taken"|"accepted"|"declined"|"done"|"free"|"ended"|"blocked";
 student?:string;mine?:boolean;incoming?:boolean;
};
export type LiveData={requests:Ticket[];fits:(Fit&{machine:string})[]};
export type Action={action:"fit";machine:string;settings:Fit}|{action:Kind;machine:string}|{action:"take"|"done"|"accept"|"decline"|"dismiss";id:string};
export const blank:LiveData={requests:[],fits:[]};
