%{
#include <stdio.h>
#include <stdlib.h>
#include "y.tab.h"
%}

%%
[a-zA-Z]     { yylval.char_val = yytext[0]; return LITERAL; }
"+"             { return PLUS; }
"-"             { return MINUS; }
"/"             { return DIVIDE; }
"*"             { return KLEENE; }
"("             { return LPAREN; }
")"             { return RPAREN; }
"\n"            { return END; }
.               { /* ignore other characters */ }
%%

int yywrap(void) {
    return 1;
}
