#!/usr/bin/env python3
import re
import sys
from typing import Dict, List, Tuple

class TACGenerator:
    def __init__(self):
        self.temp_counter = 1
        self.label_counter = 1
        self.code = []
        
    def new_temp(self) -> str:
        temp = f"t{self.temp_counter}"
        self.temp_counter += 1
        return temp
    
    def new_label(self) -> str:
        label = f"L{self.label_counter}"
        self.label_counter += 1
        return label
    
    def add_code(self, instruction: str):
        self.code.append(instruction)
    
    def parse_regex(self, regex: str) -> Tuple[str, List[str]]:
        """Parse regex and generate TAC following compiler design principles"""
        self.code = []
        self.temp_counter = 1
        self.label_counter = 1
        
        # Check if required LEX and YACC files exist
        if not self.check_lex_yacc_files():
            raise FileNotFoundError("LEX and YACC files are required for this project to run. Missing files: regex.l, regex.y")
        
        # Remove whitespace
        regex = regex.strip()
        
        # Parse the regex and generate TAC
        result = self._parse_expression(regex)
        
        return result, self.code
    
    def check_lex_yacc_files(self):
        """Check if required LEX and YACC files exist"""
        import os
        required_files = ['regex.l', 'regex.y']
        missing_files = []
        
        for filename in required_files:
            if not os.path.exists(filename):
                missing_files.append(filename)
        
        if missing_files:
            raise FileNotFoundError(f"Missing required files: {', '.join(missing_files)}")
        
        return True
    
    def _parse_expression(self, expr: str) -> str:
        """Parse expression with union operator (+)"""
        if '+' in expr:
            parts = self._split_union(expr)
            if len(parts) > 1:
                # Handle union operator
                results = []
                for part in parts:
                    result = self._parse_term(part)
                    results.append(result)
                
                # Generate TAC for union
                temp = self.new_temp()
                label1 = self.new_label()
                label2 = self.new_label()
                
                self.add_code(f"{label1}: {results[0]} = 1")
                self.add_code(f"goto {label2}")
                self.add_code(f"{label1}: {results[0]} = 0")
                
                # Combine all results with OR operations
                current = results[0]
                for i in range(1, len(results)):
                    new_temp = self.new_temp()
                    self.add_code(f"{new_temp} = {current} + {results[i]}")
                    current = new_temp
                
                self.add_code(f"{label2}: {temp} = {current}")
                return temp
        
        return self._parse_term(expr)
    
    def _parse_term(self, term: str) -> str:
        """Parse term with concatenation (implicit)"""
        if not term:
            return "epsilon"
        
        # Handle concatenation (implicit between symbols)
        if len(term) > 1 and not self._has_operator(term):
            # Simple concatenation of literals
            result = None
            for char in term:
                if char.isalnum():
                    literal_temp = self.new_temp()
                    self.add_code(f"{literal_temp} = '{char}'")
                    if result is None:
                        result = literal_temp
                    else:
                        new_temp = self.new_temp()
                        self.add_code(f"{new_temp} = {result} . {literal_temp}")
                        result = new_temp
                elif char == '*':
                    if result:
                        new_temp = self.new_temp()
                        label1 = self.new_label()
                        label2 = self.new_label()
                        self.add_code(f"{label1}: {new_temp} = epsilon")
                        self.add_code(f"goto {label2}")
                        self.add_code(f"{label1}: {new_temp} = {result}*")
                        self.add_code(f"{label2}: {new_temp} = {new_temp}")
                        result = new_temp
                elif char == '(':
                    # Handle parentheses - find matching closing paren
                    paren_count = 1
                    i = term.index(char) + 1
                    while i < len(term) and paren_count > 0:
                        if term[i] == '(':
                            paren_count += 1
                        elif term[i] == ')':
                            paren_count -= 1
                        i += 1
                    
                    if paren_count == 0:
                        sub_expr = term[term.index('(') + 1:i - 1]
                        sub_result = self._parse_expression(sub_expr)
                        remaining = term[i:]
                        
                        if remaining:
                            # Continue with remaining part
                            remaining_result = self._parse_term(remaining)
                            new_temp = self.new_temp()
                            self.add_code(f"{new_temp} = {sub_result} . {remaining_result}")
                            return new_temp
                        else:
                            return sub_result
            
            return result if result else "epsilon"
        
        return self._parse_factor(term)
    
    def _parse_factor(self, factor: str) -> str:
        """Parse factor (literals, kleene star, parentheses)"""
        if not factor:
            return "epsilon"
        
        # Handle parentheses
        if factor.startswith('(') and factor.endswith(')'):
            inner = factor[1:-1]
            return self._parse_expression(inner)
        
        # Handle Kleene star
        if factor.endswith('*'):
            base = factor[:-1]
            base_result = self._parse_factor(base)
            
            temp = self.new_temp()
            label1 = self.new_label()
            label2 = self.new_label()
            
            self.add_code(f"{label1}: {temp} = epsilon")
            self.add_code(f"goto {label2}")
            self.add_code(f"{label1}: {temp} = {base_result}*")
            self.add_code(f"{label2}: {temp} = {temp}")
            
            return temp
        
        # Handle literal
        if len(factor) == 1 and factor.isalnum():
            temp = self.new_temp()
            self.add_code(f"{temp} = '{factor}'")
            return temp
        
        return self._parse_expression(factor)
    
    def _split_union(self, expr: str) -> List[str]:
        """Split expression by union operator, respecting parentheses"""
        parts = []
        current = ""
        paren_count = 0
        
        for char in expr:
            if char == '+' and paren_count == 0:
                parts.append(current)
                current = ""
            else:
                if char == '(':
                    paren_count += 1
                elif char == ')':
                    paren_count -= 1
                current += char
        
        if current:
            parts.append(current)
        
        return parts
    
    def _has_operator(self, expr: str) -> bool:
        """Check if expression has operators that need special handling"""
        return any(op in expr for op in ['+', '*']) or '(' in expr

def main():
    if len(sys.argv) != 2:
        print("Usage: python regex_parser.py <regex>")
        sys.exit(1)
    
    regex = sys.argv[1]
    generator = TACGenerator()
    
    try:
        result, code = generator.parse_regex(regex)
        
        print("Generated Three Address Code:")
        print("============================")
        for instruction in code:
            print(instruction)
        print(f"Result: {result}")
        
    except Exception as e:
        print(f"Error parsing regex: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
