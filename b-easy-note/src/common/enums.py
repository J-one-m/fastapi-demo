"""跨层共享的枚举

模型层（SQLAlchemy）和接口层（Pydantic）都从这里导入，
避免两边各定义一份导致取值漂移。
"""
import enum


"""枚举类型

    enum.Enum： 提供枚举能力：成员唯一、不可变、可遍历、其中Gender.MALE是单例
    str 让每一个枚举值都是字符串，方便在接口层直接使用
    注意：枚举值的类型都是统一的，不能混用，如果有这种需求，那就使用其它的定义方式，例如字典或者元组

"""
class Gender(str, enum.Enum):
    MALE = "男"
    FEMALE = "女"
    SECRET = "保密"

class NoteType(str, enum.Enum):
    YEAR = "年"
    MONTH = "月"
    DAY = "日"


