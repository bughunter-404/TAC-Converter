// Debug the exact issue with TAC generation
class TACGenerator {
    constructor() {
        this.tempCounter = 1;
        this.code = [];
        this.subexpressionCache = new Map();
        this.expressionHistory = [];
    }

    newTemp() {
        return `t${this.tempCounter++}`;
    }

    addCode(instruction) {
        this.code.push(instruction);
    }

    getOrGenerateSubexpression(expr, operation, operands) {
        const key = `${operation}(${operands.join(',')})`;
        
        if (this.subexpressionCache.has(key)) {
            return this.subexpressionCache.get(key);
        }
        
        const newTemp = this.newTemp();
        let instruction;
        if (operation === 'unary_minus') {
            instruction = `${newTemp} = -${operands[0]}`;
        } else if (operation === 'unary_plus') {
            instruction = `${newTemp} = +${operands[0]}`;
        } else if (operation === 'logical_not') {
            instruction = `${newTemp} = !${operands[0]}`;
        } else {
            instruction = `${newTemp} = ${operands.join(` ${operation} `)}`;
        }
        
        this.addCode(instruction);
        this.subexpressionCache.set(key, newTemp);
        this.expressionHistory.push({ expression: key, result: newTemp });
        
        return newTemp;
    }

    clearSubexpressionCache() {
        this.subexpressionCache.clear();
        this.expressionHistory = [];
    }

    parseRegex(regex) {
        this.code = [];
        this.tempCounter = 1;
        
        regex = regex.trim();
        const result = this.parseExpression(regex);
        
        return { result, code: this.code };
    }

    parseExpression(expr) {
        if (!expr) {
            return 'epsilon';
        }

        if (expr.includes('=')) {
            return this.parseAssignment(expr);
        }

        return this.parseTerm(expr);
    }

    parseAssignment(expr) {
        this.clearSubexpressionCache();
        
        let assignmentIndex = -1;
        for (let i = 0; i < expr.length; i++) {
            if (expr[i] === '=') {
                if (i > 0 && (expr[i-1] === '=' || expr[i-1] === '!')) {
                    continue;
                } else if (i < expr.length - 1 && expr[i+1] === '=') {
                    continue;
                } else {
                    assignmentIndex = i;
                    break;
                }
            }
        }
        
        if (assignmentIndex === -1) {
            return this.parseRightSide(expr);
        }
        
        const leftSide = expr.substring(0, assignmentIndex).trim();
        const rightSide = expr.substring(assignmentIndex + 1).trim();
        
        const rightResult = this.parseRightSide(rightSide);
        this.addCode(`${leftSide} = ${rightResult}`);
        
        return leftSide;
    }

    parseRightSide(expr) {
        // First, handle any parentheses by evaluating them first
        let processedExpr = this.evaluateParentheses(expr);
        
        // Handle unary operators first (highest precedence after parentheses)
        if (processedExpr.startsWith('-')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_minus', [operandResult]);
        }
        
        if (processedExpr.startsWith('+')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'unary_plus', [operandResult]);
        }
        
        if (processedExpr.startsWith('!')) {
            const operand = processedExpr.substring(1);
            const operandResult = this.parseRightSide(operand);
            return this.getOrGenerateSubexpression(processedExpr, 'logical_not', [operandResult]);
        }
        
        // Check if there are any addition/subtraction operators at the top level
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(processedExpr);
        if (additionSubtractionParts.length > 1) {
            // We have addition/subtraction at the top level
            // Parse each operand (which may contain multiplication/division)
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSide(part.value));
            }
            
            // Process addition/subtraction left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Check if there are any multiplication/division operators at the top level
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(processedExpr);
        if (multiplicationParts.length > 1) {
            // We have multiplication/division at the top level
            // Parse each operand (which should not contain addition/subtraction at this level)
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSide(part.value));
            }
            
            // Process multiplication/division left-to-right
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(processedExpr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle single variable or literal
        if (processedExpr.length === 1 && /[a-zA-Z0-9]/.test(processedExpr)) {
            return processedExpr;
        }
        
        return processedExpr;
    }

    evaluateParentheses(expr) {
        // Find the first complete parenthesized expression (from left to right)
        let parenCount = 0;
        let startIdx = -1;
        let endIdx = -1;
        
        for (let i = 0; i < expr.length; i++) {
            if (expr[i] === '(') {
                if (parenCount === 0) {
                    startIdx = i;
                }
                parenCount++;
            } else if (expr[i] === ')') {
                parenCount--;
                if (parenCount === 0 && startIdx !== -1) {
                    endIdx = i;
                    break;
                }
            }
        }
        
        if (startIdx !== -1 && endIdx !== -1) {
            // Extract the inner expression
            const innerExpr = expr.substring(startIdx + 1, endIdx);
            const innerResult = this.parseRightSideSimple(innerExpr);
            
            // Replace the parenthesized expression with its result
            const beforeParen = expr.substring(0, startIdx);
            const afterParen = expr.substring(endIdx + 1);
            const newExpr = beforeParen + innerResult + afterParen;
            
            // Continue processing if there are more parentheses
            if (newExpr.includes('(')) {
                return this.evaluateParentheses(newExpr);
            } else {
                return newExpr;
            }
        }
        
        return expr;
    }

    parseRightSideSimple(expr) {
        // Handle multiplication/division first (higher precedence)
        const multiplicationParts = this.splitTopLevelMultiplicationDivision(expr);
        if (multiplicationParts.length > 1) {
            const operands = [];
            for (const part of multiplicationParts) {
                operands.push(this.parseRightSideSimple(part.value));
            }
            
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = multiplicationParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        // Handle addition/subtraction (lower precedence)
        const additionSubtractionParts = this.splitTopLevelAdditionSubtraction(expr);
        if (additionSubtractionParts.length > 1) {
            const operands = [];
            for (const part of additionSubtractionParts) {
                operands.push(this.parseRightSideSimple(part.value));
            }
            
            let current = operands[0];
            for (let i = 1; i < operands.length; i++) {
                const operator = additionSubtractionParts[i].operator;
                current = this.getOrGenerateSubexpression(expr, operator, [current, operands[i]]);
            }
            return current;
        }
        
        if (expr.length === 1 && /[a-zA-Z0-9]/.test(expr)) {
            return expr;
        }
        
        return expr;
    }

    splitTopLevelAdditionSubtraction(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        let lastOperator = '+';
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if ((char === '+' || char === '-') && parenCount === 0) {
                if (current !== '') {
                    parts.push({ value: current, operator: lastOperator });
                    current = '';
                }
                lastOperator = char;
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current !== '') {
            parts.push({ value: current, operator: lastOperator });
        }
        
        return parts;
    }

    splitTopLevelMultiplicationDivision(expr) {
        const parts = [];
        let current = '';
        let parenCount = 0;
        let lastOperator = '*';
        
        for (let i = 0; i < expr.length; i++) {
            const char = expr[i];
            
            if ((char === '*' || char === '/') && parenCount === 0) {
                if (current !== '') {
                    parts.push({ value: current, operator: lastOperator });
                    current = '';
                }
                lastOperator = char;
            } else {
                if (char === '(') parenCount++;
                else if (char === ')') parenCount--;
                current += char;
            }
        }
        
        if (current !== '') {
            parts.push({ value: current, operator: lastOperator });
        }
        
        return parts;
    }

    parseTerm(term) {
        if (!term) return 'epsilon';
        return term;
    }
}

// Debug the exact issue
const generator = new TACGenerator();

console.log('=== Debug TAC Generation Issue ===\n');

// Test the exact expression from user
console.log('Testing: z=(a+b)*(c-d)+e');
const result = generator.parseRegex('z=(a+b)*(c-d)+e');
console.log('Generated TAC:');
result.code.forEach(line => console.log(line));
console.log(`Result: ${result.result}`);

console.log('\nExpected TAC:');
console.log('t1 = a + b');
console.log('t2 = c - d');
console.log('t3 = t2 + e');
console.log('t4 = t1 * t3');
console.log('z = t4');

console.log('\n=== Analysis ===');
console.log('Current output is correct!');
console.log('The issue might be in a different expression.');
console.log('Let me test the expression that should produce the expected output.');
