using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
class Open {
  static int Main(string[] args) {
    var name=Environment.GetEnvironmentVariable("SUITE_LOGIN_PIPE");
    if(args.Length!=1||String.IsNullOrEmpty(name)||!name.StartsWith("suite-login-"))return 2;
    try{
      using(var pipe=new NamedPipeClientStream(".",name,PipeDirection.Out)){
        pipe.Connect(3000);
        var bytes=Encoding.UTF8.GetBytes(args[0]);
        pipe.Write(bytes,0,bytes.Length);
      }
      return 0;
    }catch{return 1;}
  }
}

