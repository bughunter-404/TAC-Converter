#!/usr/bin/env python3
import http.server
import socketserver
import json
import urllib.parse
import os
from pathlib import Path

class RegexHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/':
            self.serve_file('index.html')
        elif self.path == '/regex_parser.js':
            self.serve_file('regex_parser.js')
        else:
            super().do_GET()
    
    def do_POST(self):
        if self.path == '/convert':
            self.handle_convert()
        else:
            self.send_error(404)
    
    def serve_file(self, filename):
        try:
            with open(filename, 'r', encoding='utf-8') as f:
                content = f.read()
            
            content_type = 'text/html'
            if filename.endswith('.js'):
                content_type = 'application/javascript'
            elif filename.endswith('.css'):
                content_type = 'text/css'
            
            self.send_response(200)
            self.send_header('Content-type', content_type)
            self.send_header('Content-length', str(len(content.encode('utf-8'))))
            self.end_headers()
            self.wfile.write(content.encode('utf-8'))
        except FileNotFoundError:
            self.send_error(404, f"File not found: {filename}")
    
    def handle_convert(self):
        content_length = int(self.headers['Content-Length'])
        post_data = self.rfile.read(content_length)
        
        try:
            data = json.loads(post_data.decode('utf-8'))
            regex = data.get('regex', '')
            
            if not regex:
                self.send_json_response({'error': 'No regex provided'}, 400)
                return
            
            # Check if required LEX and YACC files exist
            if not self.check_lex_yacc_files():
                self.send_json_response({
                    'error': 'LEX and YACC files are required for this project to run',
                    'missing_files': ['regex.l', 'regex.y']
                }, 500)
                return
            
            # Import and use the TAC generator
            import sys
            sys.path.append(os.path.dirname(os.path.abspath(__file__)))
            
            # Since we can't import the Python module directly in this context,
            # we'll implement the conversion logic inline
            result = self.generate_tac(regex)
            
            self.send_json_response(result)
            
        except Exception as e:
            self.send_json_response({'error': str(e)}, 500)
    
    def generate_tac(self, regex):
        """Generate TAC for regex - simplified version for server"""
        temp_counter = 1
        label_counter = 1
        code = []
        
        def new_temp():
            nonlocal temp_counter
            temp = f"t{temp_counter}"
            temp_counter += 1
            return temp
        
        def new_label():
            nonlocal label_counter
            label = f"L{label_counter}"
            label_counter += 1
            return label
        
        def add_code(instruction):
            code.append(instruction)
        
        # Parse the expression with proper operator precedence
        result = self._parse_expression_full(regex, new_temp, add_code, new_label)
        
        return {
            'result': result,
            'code': code,
            'temp_count': temp_counter - 1,
            'label_count': label_counter - 1,
            'instruction_count': len(code)
        }
    
    def _parse_expression_full(self, regex, new_temp, add_code, new_label):
        """Parse expression with proper handling of + operators and parentheses"""
        # First, handle top-level + operators (outside parentheses)
        if self._has_top_level_plus(regex):
            parts = self._split_top_level_union(regex)
            results = []
            
            for part in parts:
                if part.startswith('(') and part.endswith(')'):
                    # Handle parentheses expression
                    sub_expr = part[1:-1]
                    sub_result = self._parse_expression_full(sub_expr, new_temp, add_code, new_label)
                    results.append(sub_result)
                elif '+' in part:
                    # Recursive call for nested + operators
                    sub_result = self._parse_expression_full(part, new_temp, add_code, new_label)
                    results.append(sub_result)
                else:
                    # Handle simple term
                    term_result = self._parse_simple_term(part, new_temp, add_code)
                    results.append(term_result)
            
            # Combine results with OR operations
            if len(results) > 1:
                current = results[0]
                for i in range(1, len(results)):
                    new_temp_var = new_temp()
                    add_code(f"{new_temp_var} = {current} + {results[i]}")
                    current = new_temp_var
                return current
            else:
                return results[0]
        else:
            # No top-level + operators, handle as simple expression
            return self._parse_simple_term(regex, new_temp, add_code)
    
    def _has_top_level_plus(self, expr):
        """Check if expression has + operators at the top level (not inside parentheses)"""
        paren_count = 0
        for char in expr:
            if char == '(':
                paren_count += 1
            elif char == ')':
                paren_count -= 1
            elif char == '+' and paren_count == 0:
                return True
        return False
    
    def _split_top_level_union(self, expr):
        """Split expression by top-level + operators, respecting parentheses"""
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
    
    def _parse_simple_term(self, term, new_temp, add_code):
        """Parse simple term (concatenation of literals)"""
        if not term:
            return "epsilon"
        
        result = None
        i = 0
        while i < len(term):
            char = term[i]
            
            if char.isalnum():
                temp = new_temp()
                add_code(f"{temp} = '{char}'")
                if result is None:
                    result = temp
                else:
                    new_temp_var = new_temp()
                    add_code(f"{new_temp_var} = {result} . {temp}")
                    result = new_temp_var
            elif char == '*':
                if result:
                    new_temp_var = new_temp()
                    label1 = new_label()
                    label2 = new_label()
                    add_code(f"{label1}: {new_temp_var} = epsilon")
                    add_code(f"goto {label2}")
                    add_code(f"{label1}: {new_temp_var} = {result}*")
                    add_code(f"{label2}: {new_temp_var} = {new_temp_var}")
                    result = new_temp_var
            elif char == '(':
                # Handle nested parentheses
                paren_count = 1
                j = i + 1
                while j < len(term) and paren_count > 0:
                    if term[j] == '(':
                        paren_count += 1
                    elif term[j] == ')':
                        paren_count -= 1
                    j += 1
                
                if paren_count == 0:
                    sub_expr = term[i + 1:j - 1]
                    sub_result = self._parse_expression_full(sub_expr, new_temp, add_code, new_label)
                    if result:
                        new_temp_var = new_temp()
                        add_code(f"{new_temp_var} = {result} . {sub_result}")
                        result = new_temp_var
                    else:
                        result = sub_result
                    i = j - 1
            i += 1
        
        return result if result else "epsilon"
    
    def _split_union(self, expr):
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
    
    def check_lex_yacc_files(self):
        """Check if required LEX and YACC files exist"""
        required_files = ['regex.l', 'regex.y']
        missing_files = []
        
        for filename in required_files:
            if not os.path.exists(filename):
                missing_files.append(filename)
        
        return len(missing_files) == 0
    
    def send_json_response(self, data, status_code=200):
        json_data = json.dumps(data)
        self.send_response(status_code)
        self.send_header('Content-type', 'application/json')
        self.send_header('Content-length', str(len(json_data)))
        self.end_headers()
        self.wfile.write(json_data.encode('utf-8'))

def run_server(port=8000):
    handler = RegexHandler
    
    with socketserver.TCPServer(("", port), handler) as httpd:
        print(f"Server running at http://localhost:{port}")
        print("Press Ctrl+C to stop the server")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped")

if __name__ == "__main__":
    import sys
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    run_server(port)
