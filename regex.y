%{
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
    char temp[20];
    char code[1000];
} TacInfo;

TacInfo* new_tac() {
    TacInfo* tac = (TacInfo*)malloc(sizeof(TacInfo));
    strcpy(tac->temp, "");
    strcpy(tac->code, "");
    return tac;
}

int temp_counter = 1;
int label_counter = 1;

char* new_temp() {
    static char temp[20];
    sprintf(temp, "t%d", temp_counter++);
    return temp;
}

char* new_label() {
    static char label[20];
    sprintf(label, "L%d", label_counter++);
    return label;
}

void append_code(TacInfo* tac, const char* code) {
    strcat(tac->code, code);
    strcat(tac->code, "\n");
}

%}

%union {
    char char_val;
    TacInfo* tac_info;
}

%token <char_val> LITERAL
%token PLUS MINUS DIVIDE KLEENE LPAREN RPAREN ASSIGN END
%type <tac_info> expr term factor

%left PLUS MINUS
%left DIVIDE
%right KLEENE
%nonassoc ASSIGN

%%

input:
    LITERAL ASSIGN expr END {
        printf("Generated Three Address Code:\n");
        printf("============================\n");
        printf("%s", $2->code);
        printf("%s = %s\n", $1, $2->temp);
    }
    | expr END {
        printf("Generated Three Address Code:\n");
        printf("============================\n");
        printf("%s", $1->code);
        printf("Result: %s\n", $1->temp);
    }
    ;

expr:
    expr PLUS term {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, $3->code);
        sprintf($$->code + strlen($$->code), "%s = %s + %s\n", temp, $1->temp, $3->temp);
        strcpy($$->temp, temp);
    }
    | expr MINUS term {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, $3->code);
        sprintf($$->code + strlen($$->code), "%s = %s - %s\n", temp, $1->temp, $3->temp);
        strcpy($$->temp, temp);
    }
    | expr DIVIDE term {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, $3->code);
        sprintf($$->code + strlen($$->code), "%s = %s / %s\n", temp, $1->temp, $3->temp);
        strcpy($$->temp, temp);
    }
    | expr UNION term {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, $3->code);
        sprintf($$->code + strlen($$->code), "%s = %s | %s\n", temp, $1->temp, $3->temp);
        strcpy($$->temp, temp);
    }
    | term {
        $$ = $1;
    }
    ;

term:
    term factor {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, $2->code);
        sprintf($$->code + strlen($$->code), "%s = %s . %s\n", temp, $1->temp, $2->temp);
        strcpy($$->temp, temp);
    }
    | factor {
        $$ = $1;
    }
    ;

factor:
    LITERAL {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s = '%c'\n", temp, $1);
        strcpy($$->temp, temp);
    }
    | factor KLEENE {
        $$ = new_tac();
        char* temp = new_temp();
        sprintf($$->code, "%s%s", $1->code, "");
        sprintf($$->code + strlen($$->code), "%s = %s*\n", temp, $1->temp);
        strcpy($$->temp, temp);
    }
    | LPAREN expr RPAREN {
        $$ = $2;
    }
    ;

%%

int main() {
    printf("Regular Expression to Three Address Code Converter\n");
    printf("Enter a regular expression (followed by Enter):\n");
    yyparse();
    return 0;
}

int yyerror(char *s) {
    printf("Error: %s\n", s);
    return 0;
}
